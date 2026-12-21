Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

projectDir = fso.GetParentFolderName(WScript.ScriptFullName)
pythonwExe = fso.BuildPath(projectDir, ".venv\Scripts\pythonw.exe")
entryScript = fso.BuildPath(projectDir, "run.py")

If Not fso.FileExists(pythonwExe) Then
  MsgBox "Ambiente Python (.venv) non trovato in:" & vbCrLf & pythonwExe & vbCrLf & vbCrLf & "Esegui prima: python -m venv .venv && .venv\Scripts\python.exe -m pip install -r requirements.txt", vbCritical, "Morbeus Markdown Workspace"
  WScript.Quit 1
End If

shell.CurrentDirectory = projectDir
shell.Run """" & pythonwExe & """ """ & entryScript & """", 0, False
