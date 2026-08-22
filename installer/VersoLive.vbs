Option Explicit

Dim shell, fso, folder
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)

' Inicia o servidor sem abrir uma janela preta do terminal.
shell.Run Chr(34) & folder & "\node.exe" & Chr(34) & " " & Chr(34) & folder & "\server.js" & Chr(34), 0, False
WScript.Sleep 1500
shell.Run "http://localhost:3000/control.html", 1, False
shell.Run "http://localhost:3000/display.html", 1, False
