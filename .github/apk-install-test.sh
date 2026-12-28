P=vn.vuaphapsu.game
ins(){ echo "  $1 -> $(adb install --no-streaming -r $1 2>&1 | grep -E 'Success|Failure|INSTALL_|rror' | tr '\n' ' ')"; }
echo "CASE2 other key over:"; ins otherkey.apk; ins new.apk; adb uninstall $P
echo "CASE3 358 installed, then 316:"; ins hi.apk; ins new.apk; adb uninstall $P
echo "CASE4 after uninstall:"; ins new.apk
exit 0
