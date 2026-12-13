[Setup]
AppId=GustavoShneiter.VersoLive
AppName=Verso Live
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\Verso Live
DefaultGroupName=Verso Live
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
OutputBaseFilename=VersoLive-v{#AppVersion}-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
CloseApplicationsFilter=node.exe
RestartApplications=no

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na área de trabalho"

[Files]
Source: "{#NodeExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\server.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\programming.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\public\*"; DestDir: "{app}\public"; Flags: ignoreversion recursesubdirs
Source: "..\data\versions\*.json"; DestDir: "{app}\data\versions"; Flags: ignoreversion
Source: "..\node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs; Excludes: ".bin"
Source: "VersoLive.vbs"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Verso Live"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\VersoLive.vbs"""; WorkingDir: "{app}"
Name: "{userdesktop}\Verso Live"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\VersoLive.vbs"""; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\VersoLive.vbs"""; WorkingDir: "{app}"; Description: "Abrir Verso Live"; Flags: nowait postinstall skipifsilent
