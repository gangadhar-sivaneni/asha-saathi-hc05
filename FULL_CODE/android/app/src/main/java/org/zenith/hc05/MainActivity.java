package org.zenith.hc05;

import android.os.Build;
import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must run first: it switches to the no-title-bar theme before anything creates the window.
        SplashScreen.installSplashScreen(this);
        registerPlugin(OfflineVoice.class);
        registerPlugin(AccountBrowser.class);
        registerPlugin(ConnectTools.class);
        // Capacitor installs the system bar and keyboard inset listener during startup.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setBackgroundColor(Color.WHITE);
        // No grey strip behind the system buttons: the tab bar and system bar read as one white bar.
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .show(WindowInsetsCompat.Type.systemBars());
        if (getBridge() == null) return;
        WebView web = getBridge().getWebView();
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        // Back closes an open sheet, then returns to Ask, then leaves the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("!!(window.onBack && window.onBack())", handled -> {
                    if (!"true".equals(handled)) moveTaskToBack(true);
                });
            }
        });
        web.post(() -> ViewCompat.requestApplyInsets(getWindow().getDecorView()));
    }
}
