const { withAndroidStyles, withMainActivity } = require("expo/config-plugins");

/**
 * app.json 의 설정만으로는 고칠 수 없는 안드로이드의 네 가지.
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

const PACKAGE = /^package .+$/m;
const IMPORTS = `
import android.app.ActivityManager
import android.content.Intent
import androidx.appcompat.app.AppCompatDelegate
import expo.modules.webbrowser.BrowserProxyActivity`;

const CREATE = /super\.onCreate\(null\)\s*\}/;
const START = `AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES)
    val reopened = savedInstanceState != null || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    if (reopened) intent = Intent(Intent.ACTION_MAIN)
    super.onCreate(null)
    if (intent.action == Intent.ACTION_VIEW) closeWindows()
  }

  override fun onNewIntent(intent: Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
    if (intent.action == Intent.ACTION_VIEW) closeWindows()
  }

  override fun startActivity(intent: Intent, options: Bundle?) {
    if (isWindow(intent)) closeWindows(except = intent.getStringExtra(BrowserProxyActivity.EXTRA_URL))
    super.startActivity(intent, options)
  }

  private fun isWindow(intent: Intent?) = intent?.component?.className == BrowserProxyActivity::class.java.name

  private fun closeWindows(except: String? = null) {
    for (task in getSystemService(ActivityManager::class.java).appTasks) {
      // 그사이 저절로 닫힌 창이면 오류가 난다
      runCatching {
        val opened = task.taskInfo?.baseIntent
        val same = except != null && opened?.getStringExtra(BrowserProxyActivity.EXTRA_URL) == except
        if (isWindow(opened) && !same) task.finishAndRemoveTask()
      }
    }
  }`;

/**
 * 켜질 때 하는 일.
 * - 어두운 모드: 폰이 밝은 테마면 아래의 뒤로 · 홈 버튼 막대가 밝은 회색으로 나온다. app.json 의 userInterfaceStyle 은 막대를 칠한 뒤에야 들어가서 그 전에 정한다.
 *
 * 뒤에서 꺼진 앱이 다시 켜질 때 받는 주소 (다른 앱에서 연 파일, 로그인하고 돌아온 주소).
 * - onCreate: 안드로이드가 예전에 받은 주소를 또 준다. 잊지 않으면 예전에 연 영상이 다시 열린다.
 * - onNewIntent: 새로 받은 주소는 여기로 오는데, 아직 JS 가 없어 그대로 두면 버려진다. 앱이 켜지면서 읽는 자리에 넣어 둔다.
 *
 * 앱이 연 브라우저 창 (로그인 · 약관). 앱과 따로 된 창이라 홈으로 나가면 남고, 하나가 남아 있으면 안드로이드는 새 주소를 여는 대신 그 창을 앞으로 가져온다.
 * 카카오 창이 남아 있으면 구글을 눌러도 카카오가 나온다.
 * - startActivity: 창을 열기 전에 남은 창을 닫는다. 같은 주소의 창은 둔다: 인증 번호를 보러 나갔다가 앱에서 다시 누른 사람에게 보던 창이 이어진다.
 * - 주소를 받았을 때: 창이 할 일을 마쳤으니 닫는다. expo-web-browser 도 닫지만, 앱이 꺼졌다 켜지면 자기가 연 창을 잊는다.
 */
function withStart(config) {
  return withMainActivity(config, (mod) => {
    const { contents } = mod.modResults;
    if (contents.includes(START)) return mod;
    if (!CREATE.test(contents)) throw new Error("withAndroidFixes: MainActivity 의 onCreate 가 바뀌었습니다");
    mod.modResults.contents = contents.replace(PACKAGE, (line) => line + IMPORTS).replace(CREATE, () => START);
    return mod;
  });
}
