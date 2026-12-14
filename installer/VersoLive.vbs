Option Explicit

Dim shell, fso, folder, port, base, tries
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)

port = shell.Environment("PROCESS")("VERSO_LIVE_PORT")
If port = "" Then port = "3000"
base = "http://localhost:" & port

If Not Ready(base) Then
    shell.Run Chr(34) & folder & "\node.exe" & Chr(34) & " " & Chr(34) & folder & "\server.js" & Chr(34), 0, False
    For tries = 1 To 40
        WScript.Sleep 250
        If Ready(base) Then Exit For
    Next
End If

If tries = 41 Then
    MsgBox "O Verso Live nao iniciou. Verifique a instalacao ou se a porta esta ocupada.", vbExclamation, "Verso Live"
    WScript.Quit 1
End If

shell.Run base & "/control.html", 1, False
shell.Run base & "/display.html", 1, False

Function Ready(url)
    Dim request
    On Error Resume Next
    Set request = CreateObject("WinHttp.WinHttpRequest.5.1")
    request.SetTimeouts 400, 400, 400, 400
    request.Open "GET", url & "/api/bible/versions", False
    request.Send
    Ready = False
    If Err.Number = 0 Then
        Ready = request.Status = 200 And InStr(request.ResponseText, """versions""") > 0
    End If
End Function
