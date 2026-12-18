!define NAMISTACK_ASSOCIATIONS "Software\Classes\SystemFileAssociations"
!define NAMISTACK_VIDEO_ACTIONS "NamiStack.VideoActions"

!macro NamiStackVideoVerb VERB LABEL ARGUMENT
  WriteRegStr SHCTX "Software\Classes\${NAMISTACK_VIDEO_ACTIONS}\shell\${VERB}" "MUIVerb" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\${NAMISTACK_VIDEO_ACTIONS}\shell\${VERB}" "MultiSelectModel" "Single"
  WriteRegStr SHCTX "Software\Classes\${NAMISTACK_VIDEO_ACTIONS}\shell\${VERB}\command" "" '$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" ${ARGUMENT} $\"%1$\"'
!macroend

!macro NamiStackRegisterVideo EXTENSION
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "MUIVerb" "NamiStack"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "MultiSelectModel" "Single"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "ExtendedSubCommandsKey" "${NAMISTACK_VIDEO_ACTIONS}"
!macroend

!macro NamiStackRegisterAudio EXTENSION
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "MUIVerb" "Convert with NamiStack"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "MultiSelectModel" "Single"
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack" "NeverDefault" ""
  WriteRegStr SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack\command" "" '$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" --convert $\"%1$\"'
!macroend

!macro NamiStackRemoveVerb EXTENSION
  DeleteRegKey SHCTX "${NAMISTACK_ASSOCIATIONS}\${EXTENSION}\shell\NamiStack"
!macroend

!macro NamiStackVideoExtensions OPERATION
  !insertmacro ${OPERATION} ".mp4"
  !insertmacro ${OPERATION} ".mov"
  !insertmacro ${OPERATION} ".mkv"
  !insertmacro ${OPERATION} ".avi"
  !insertmacro ${OPERATION} ".webm"
  !insertmacro ${OPERATION} ".m4v"
  !insertmacro ${OPERATION} ".wmv"
  !insertmacro ${OPERATION} ".mpeg"
  !insertmacro ${OPERATION} ".mpg"
  !insertmacro ${OPERATION} ".mts"
  !insertmacro ${OPERATION} ".m2ts"
!macroend

!macro NamiStackAudioExtensions OPERATION
  !insertmacro ${OPERATION} ".mp3"
  !insertmacro ${OPERATION} ".wav"
  !insertmacro ${OPERATION} ".m4a"
  !insertmacro ${OPERATION} ".aac"
  !insertmacro ${OPERATION} ".flac"
  !insertmacro ${OPERATION} ".opus"
  !insertmacro ${OPERATION} ".ogg"
  !insertmacro ${OPERATION} ".aif"
  !insertmacro ${OPERATION} ".aiff"
  !insertmacro ${OPERATION} ".wma"
!macroend

!macro customInstall
  CreateShortCut "$SENDTO\Compress with NamiStack.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--compress"
  !insertmacro NamiStackVideoVerb "01Compress" "Compress video" "--compress"
  !insertmacro NamiStackVideoVerb "02Convert" "Convert format" "--convert"
  !insertmacro NamiStackVideoVerb "03Split" "Split video" "--split"
  !insertmacro NamiStackVideoExtensions NamiStackRegisterVideo
  !insertmacro NamiStackAudioExtensions NamiStackRegisterAudio
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
!macroend

!macro customUnInstall
  Delete "$SENDTO\Compress with NamiStack.lnk"
  !insertmacro NamiStackVideoExtensions NamiStackRemoveVerb
  !insertmacro NamiStackAudioExtensions NamiStackRemoveVerb
  DeleteRegKey SHCTX "Software\Classes\${NAMISTACK_VIDEO_ACTIONS}"
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
!macroend
