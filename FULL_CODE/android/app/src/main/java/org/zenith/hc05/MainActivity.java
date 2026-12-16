package org.zenith.hc05;

import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OfflineVoice.class);
        registerPlugin(AccountBrowser.class);
        // Capacitor installs the system bar and keyboard inset listener during startup.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setBackgroundColor(Color.WHITE);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .show(WindowInsetsCompat.Type.systemBars());
        if (getBridge() == null) return;
        WebView web = getBridge().getWebView();
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.post(() -> ViewCompat.requestApplyInsets(getWindow().getDecorView()));
    }
}
