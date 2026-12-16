@echo off
reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\clipname_image_saver.folder_helper" /f
del "%~dp0clipname_image_saver.folder_helper.json" 2>nul
echo Folder helper removed.
pause
