; Instalador KtK — gerado por makensis (sem wine). Parâmetros via -D: APPID, APPNAME, SRCDIR, OUTFILE, ICON
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
RequestExecutionLevel user
ManifestDPIAware true

!include "MUI2.nsh"
!include "FileFunc.nsh"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
; atualização: abre já na pasta onde está instalado
InstallDirRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.ktk.${APPID}" "InstallLocation"
BrandingText "KtK"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalador do ${APPNAME}"
VIAddVersionKey "CompanyName" "KtK"
VIAddVersionKey "LegalCopyright" "KtK"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APPNAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o ${APPNAME} agora"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.ktk.${APPID}"

!define MUI_DIRECTORYPAGE_TEXT_TOP "Escolha a unidade e a pasta onde instalar o ${APPNAME}. Clique em Procurar... para escolher outra unidade (ex.: D: ou B:). O app sempre fica numa pasta própria chamada ${APPNAME}."
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE PastaPropria
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

; segurança: nunca instala direto na raiz de um disco ou numa pasta qualquer (a instalação limpa a pasta antes)
Function PastaPropria
  ${GetFileName} "$INSTDIR" $0
  StrCmp $0 "${APPNAME}" fim
  StrCpy $1 "$INSTDIR" "" -1
  StrCmp $1 "\" 0 +2
    StrCpy $INSTDIR "$INSTDIR" -1
  StrCpy $INSTDIR "$INSTDIR\${APPNAME}"
  fim:
FunctionEnd
Section "Install"
  ; fecha o app se estiver aberto (atualização por cima)
  nsExec::Exec 'taskkill /IM "${APPNAME}.exe" /F'
  Sleep 800
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "${SRCDIR}\*.*"
  WriteUninstaller "$INSTDIR\Desinstalar ${APPNAME}.exe"

  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${APPNAME}.exe" "" "$INSTDIR\${APPNAME}.exe" 0
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${APPNAME}.exe" "" "$INSTDIR\${APPNAME}.exe" 0

  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${APPNAME}.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "KtK"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Desinstalar ${APPNAME}.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${APPNAME}.exe" /F'
  Sleep 800
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTKEY}"
SectionEnd
