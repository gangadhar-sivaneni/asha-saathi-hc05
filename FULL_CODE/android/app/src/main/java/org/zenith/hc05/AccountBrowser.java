package org.zenith.hc05;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Google requires an external user agent. Only a PKCE code returns to the app.
@CapacitorPlugin(name = "AccountBrowser")
public class AccountBrowser extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        Uri uri = Uri.parse(call.getString("url", ""));
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null ||
                !uri.getHost().matches("[a-z0-9-]+\\.supabase\\.co") ||
                !"/auth/v1/authorize".equals(uri.getPath())) {
            call.reject("Invalid authorization URL");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri));
            call.resolve();
        } catch (RuntimeException ex) { call.reject("Browser unavailable"); }
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        Uri uri = intent.getData();
        if (uri == null || !"org.zenith.hc05".equals(uri.getScheme()) ||
                !"auth".equals(uri.getAuthority()) || !"/callback".equals(uri.getPath())) return;
        JSObject data = new JSObject();
        data.put("url", uri.toString());
        notifyListeners("callback", data, true);
    }
}
