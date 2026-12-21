"""Regression tests for the Python services. Run: python -m unittest tests.test_core"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from morbeus_app import markdown_engine as me  # noqa: E402
from morbeus_app.history_service import HistoryService  # noqa: E402
from morbeus_app.safety import network_host, read_document, resolve_local_ref, write_document  # noqa: E402
from morbeus_app.storage import MetaStore, list_all_documents  # noqa: E402
from morbeus_app.todo_service import parse_todo_markdown, update_todo_markdown  # noqa: E402


class TempCase(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name).resolve()


class Paths(TempCase):
    def test_network_hosts(self) -> None:
        for raw in (r"\\evil\s\x", "//evil/s/x", r"\\?\UNC\evil\s\x", r"/\evil\s"):
            self.assertEqual(network_host(raw), "evil", raw)
        for raw in (r"C:\a", "/home/a", "a/b", r"\\?\C:\a"):
            self.assertIsNone(network_host(raw), raw)

    def test_document_references_never_reach_the_network(self) -> None:
        for ref in ("//evil/s/x.png", r"\\evil\s\x.png", "%5C%5Cevil%5Cs%5Cx.png", "file://evil/s/x.png",
                    "https://evil/x.png", "javascript:alert(1)", "#top", ""):
            self.assertIsNone(resolve_local_ref(ref, self.dir), ref)
        self.assertEqual(resolve_local_ref("img/a%20b.png", self.dir), self.dir / "img" / "a b.png")

    def test_linter_and_preview_do_not_probe_network_paths(self) -> None:
        text = "# T\n\n![x](//evil.example/share/x.png)\n\n[y](//evil.example/share/y.md)\n"
        seen: list[str] = []
        original = Path.exists
        Path.exists = lambda p, **k: (seen.append(str(p)), original(p, **k) if "evil" not in str(p) else False)[1]  # type: ignore[assignment]
        try:
            me.lint_markdown_document(text, str(self.dir / "a.md"), "en")
            html = me.render_markdown_preview(text, "en", str(self.dir / "a.md"))["html"]
        finally:
            Path.exists = original  # type: ignore[assignment]
        self.assertFalse([p for p in seen if "evil" in p])
        self.assertNotIn("<img", html)


class Documents(TempCase):
    def roundtrip(self, before: bytes, edited: str) -> bytes:
        p = self.dir / "d.md"
        p.write_bytes(before)
        write_document(p, edited)
        return p.read_bytes()

    def test_encoding_and_newlines_are_preserved(self) -> None:
        self.assertEqual(self.roundtrip("perché\r\nsì\r\n".encode("cp1252"), "perché\nno\n"), "perché\r\nno\r\n".encode("cp1252"))
        self.assertEqual(self.roundtrip(b"\xef\xbb\xbfa\n", "b\n"), b"\xef\xbb\xbfb\n")
        self.assertEqual(self.roundtrip("a\r\n".encode("utf-16"), "b\n"), "b\r\n".encode("utf-16"))
        self.assertEqual(self.roundtrip(b"a\nb\n", "a\nc\n"), b"a\nc\n")

    def test_legacy_file_reads_without_replacement_characters(self) -> None:
        p = self.dir / "l.md"
        p.write_bytes("città €".encode("cp1252"))
        self.assertEqual(read_document(p), "città €")


class State(TempCase):
    def test_corrupt_state_is_recovered_from_backup(self) -> None:
        meta = MetaStore(self.dir, self.dir / "state.json")
        ws = self.dir / "ws"
        ws.mkdir()
        meta.add_workspace(str(ws))
        meta.update_settings({"theme": "light"})
        meta.state_file.write_text("{broken", encoding="utf-8")
        self.assertEqual(len(meta.load()["workspaces"]), 1)
        self.assertTrue(list(self.dir.glob("state.corrupt-*.json")))

    def test_single_file_moved_into_a_workspace_is_listed_once(self) -> None:
        meta = MetaStore(self.dir, self.dir / "state.json")
        ws = self.dir / "ws"
        ws.mkdir()
        meta.add_workspace(str(ws))
        single = self.dir / "s.md"
        single.write_text("# S", encoding="utf-8")
        meta.link_file(str(single))
        self.assertEqual([d["workspaceId"] for d in list_all_documents(meta)], [""])
        single.rename(ws / "s.md")
        meta.update_path_refs(str(single), str(ws / "s.md"))
        self.assertEqual(len(list_all_documents(meta)), 1)
        self.assertEqual(meta.load()["looseFiles"], [])

    def test_history_follows_a_renamed_document(self) -> None:
        history = HistoryService(MetaStore(self.dir, self.dir / "state.json"))
        old, new = str(self.dir / "a.md"), str(self.dir / "b.md")
        history.create_snapshot(old, "uno", "manual", "x")
        history.rename(old, new)
        snaps = history.list_snapshots(new)
        self.assertEqual(len(snaps), 1)
        self.assertEqual(history.get_snapshot(new, snaps[0]["id"])["content"], "uno")


class Frontmatter(unittest.TestCase):
    def test_native_yaml_types_are_json_safe(self) -> None:
        fm = me.parse_frontmatter("---\ntitle: D\nupdated: 2024-01-01\nn: .nan\n1: x\n---\nciao\n")
        json.dumps(fm, allow_nan=False)
        self.assertTrue(fm["valid"])

    def test_alias_bomb_is_refused(self) -> None:
        fm = me.parse_frontmatter("---\na: &a [x, x]\nb: [*a, *a]\n---\n")
        self.assertFalse(fm["valid"])

    def test_apply_keeps_unknown_keys(self) -> None:
        src = "---\nlayout: post\ntitle: A\nupdated: 2024-01-01\ndraft: true\n---\nciao\n"
        fields = {**me.parse_frontmatter(src)["fields"], "title": "B"}
        out = me.apply_frontmatter(src, fields)
        self.assertEqual(out, "---\nlayout: post\ntitle: B\nupdated: 2024-01-01\ndraft: true\n---\n\nciao\n")
        with self.assertRaises(ValueError):
            me.apply_frontmatter("---\na: [\n---\nx", fields)


class Rendering(TempCase):
    def test_prices_are_not_math_and_tex_is_untouched(self) -> None:
        html = me.render_markdown_preview("Costa $5 oppure $10.\n\n$$\na_1*b*c \\\\ d\n$$\n\n$x^2$\n")["html"]
        self.assertIn("$5 oppure $10", html)
        self.assertIn("a_1*b*c \\\\ d", html)
        self.assertIn('<span class="math inline">x^2</span>', html)

    def test_local_images_resolve_against_the_document(self) -> None:
        (self.dir / "a b.png").write_bytes(b"x")
        html = me.render_markdown_preview("![z](a%20b.png)", "en", str(self.dir / "d.md"))["html"]
        self.assertIn((self.dir / "a b.png").as_uri(), html)

    def test_html_export_has_callouts_and_language(self) -> None:
        out = me.export_html_document("> [!NOTE]\n> ciao\n", "standalone", "morbeus-light", True, "T", "de")
        self.assertIn('lang="de"', out)
        self.assertIn("callout-note", out)
        self.assertNotIn("[!NOTE]", out)


class Todo(unittest.TestCase):
    FILE = Path(tempfile.gettempdir()) / "p.md"
    RAW = "---\ntitle: P\nowner: Anna\n---\n# P\n\nTesto.\n\n```\n- [ ] esempio\n```\n\n- [ ] uno\n  - [ ] figlio\n- punto\n- [x] tre\n\nFine\n"

    def test_unchanged_list_is_byte_identical(self) -> None:
        doc = parse_todo_markdown(self.FILE, self.RAW, "")
        self.assertEqual([i["text"] for i in doc["items"]], ["uno", "figlio", "tre"])
        self.assertEqual(update_todo_markdown(self.FILE, self.RAW, doc), self.RAW)

    def test_toggle_and_delete_touch_only_their_lines(self) -> None:
        doc = parse_todo_markdown(self.FILE, self.RAW, "")
        doc["items"][1]["completed"] = True
        self.assertEqual(update_todo_markdown(self.FILE, self.RAW, doc), self.RAW.replace("[ ] figlio", "[x] figlio"))
        doc = parse_todo_markdown(self.FILE, self.RAW, "")
        del doc["items"][0]
        self.assertEqual(update_todo_markdown(self.FILE, self.RAW, doc), self.RAW.replace("- [ ] uno\n", ""))

    def test_title_change_keeps_other_metadata(self) -> None:
        doc = {**parse_todo_markdown(self.FILE, self.RAW, ""), "title": "Q"}
        out = update_todo_markdown(self.FILE, self.RAW, doc)
        self.assertIn("title: Q\nowner: Anna", out)
        self.assertIn("# Q\n\nTesto.", out)


if __name__ == "__main__":
    unittest.main()
