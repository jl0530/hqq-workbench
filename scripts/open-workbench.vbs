' HQQ Workbench desktop launcher (the desktop shortcut runs this with wscript.exe).
' 1. If http://127.0.0.1:5777 is already serving, just open it.
' 2. Otherwise start the dev server in the background (no console window) and wait until it answers.
' 3. Open the app in its own Edge app window (falls back to the default browser).
' Data lives in the browser under 127.0.0.1:5777, the same address as npm run dev / preview.
Option Explicit

Const URL = "http://127.0.0.1:5777/"
Dim sh, fso, root, i
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))

Function IsUp()
  Dim http
  IsUp = False
  On Error Resume Next
  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  http.setTimeouts 500, 500, 1000, 1000
  http.open "GET", URL, False
  http.send
  If Err.Number = 0 Then
    If http.status = 200 Then IsUp = True
  End If
  Err.Clear
  On Error GoTo 0
End Function

If Not IsUp() Then
  If Not fso.FileExists(root & "\node_modules\vite\bin\vite.js") Then
    MsgBox "Cannot find node_modules in " & root & vbCrLf & "Run npm install there first.", vbExclamation, "HQQ Workbench"
    WScript.Quit 1
  End If
  ' Use node.exe by full path: a shortcut's environment may not have nodejs on PATH.
  Dim node
  node = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
  If Not fso.FileExists(node) Then node = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Programs\nodejs\node.exe"
  If Not fso.FileExists(node) Then node = "node"
  sh.CurrentDirectory = root
  sh.Run """" & node & """ node_modules\vite\bin\vite.js apps/web", 0, False
  For i = 1 To 60
    WScript.Sleep 500
    If IsUp() Then Exit For
  Next
  If Not IsUp() Then
    MsgBox "The local server did not start on " & URL & vbCrLf & "Try running npm run dev in " & root & " to see the error.", vbExclamation, "HQQ Workbench"
    WScript.Quit 1
  End If
End If

Dim edge
edge = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe"
If Not fso.FileExists(edge) Then edge = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe"
If fso.FileExists(edge) Then
  sh.Run """" & edge & """ --app=" & URL, 1, False
Else
  sh.Run URL, 1, False
End If
