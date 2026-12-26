const { withAndroidStyles, withMainActivity } = require("expo/config-plugins");

/**
 * app.json 의 설정만으로는 고칠 수 없는 안드로이드의 세 가지.
 * plugins 목록의 맨 앞에 둔다. 앞에 적은 것이 나중에 실행되므로, 다른 플러그인이 테마를 다 고친 뒤에 바꾼다.
 */
module.exports = (config) => withStart(withDarkTheme(config));

/** 폰이 밝은 테마여도 글자 선택 메뉴처럼 시스템이 그리는 것이 앱처럼 어둡게 나온다 */
function withDarkTheme(config) {
  return withAndroidStyles(config, (mod) => {
    const theme = mod.modResults.resources.style?.find((style) => style.$.name === "AppTheme");
    if (!theme) throw new Error("withAndroidFixes: AppTheme 를 찾지 못했습니다");
    theme.$.parent = "Theme.AppCompat.NoActionBar";
    return mod;
  });
}

const CREATE = /super\.onCreate\(null\)\s*\}/;
const START = `androidx.appcompat.app.AppCompatDelegate.setDefaultNightMode(androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_YES)
    val reopened = savedInstanceState != null || (intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    if (reopened) intent = android.content.Intent(android.content.Intent.ACTION_MAIN)
    super.onCreate(null)
  }

  override fun onNewIntent(intent: android.content.Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }`;

/**
 * 켜질 때 하는 일.
 * - 어두운 모드: 폰이 밝은 테마면 아래의 뒤로 · 홈 버튼 막대가 밝은 회색으로 나온다. app.json 의 userInterfaceStyle 은 막대를 칠한 뒤에야 들어가서 그 전에 정한다.
 *
 * 뒤에서 꺼진 앱이 다시 켜질 때 받는 주소 (다른 앱에서 연 파일, 로그인하고 돌아온 주소).
 * - onCreate: 안드로이드가 예전에 받은 주소를 또 준다. 잊지 않으면 예전에 연 영상이 다시 열린다.
 * - onNewIntent: 새로 받은 주소는 여기로 오는데, 아직 JS 가 없어 그대로 두면 버려진다. 앱이 켜지면서 읽는 자리에 넣어 둔다.
 */
function withStart(config) {
  return withMainActivity(config, (mod) => {
    const { contents } = mod.modResults;
    if (contents.includes(START)) return mod;
    if (!CREATE.test(contents)) throw new Error("withAndroidFixes: MainActivity 의 onCreate 가 바뀌었습니다");
    mod.modResults.contents = contents.replace(CREATE, START);
    return mod;
  });
}
