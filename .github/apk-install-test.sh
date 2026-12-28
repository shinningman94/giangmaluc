P=vn.vuaphapsu.game
echo "CASE1 clean:"; adb install new.apk 2>&1 | tail -1; R=$?
adb logcat -c; adb shell am start -W -n $P/.MainActivity | tail -4; sleep 15
echo "PID: $(adb shell pidof $P)"; adb logcat -d | grep -E "FATAL|chromium.*(Error|ERR_)" | head -8
adb uninstall $P
echo "CASE2 other key over:"; adb install otherkey.apk 2>&1 | tail -1; adb install -r new.apk 2>&1 | tail -1; adb uninstall $P
echo "CASE3 versionCode 358 installed, then 316:"; adb install hi.apk 2>&1 | tail -1; adb install -r new.apk 2>&1 | tail -1; adb uninstall $P
echo "CASE4 after uninstall:"; adb install new.apk 2>&1 | tail -1
exit 0
