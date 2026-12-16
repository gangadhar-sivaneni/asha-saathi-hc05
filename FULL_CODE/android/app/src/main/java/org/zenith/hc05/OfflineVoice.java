package org.zenith.hc05;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebView;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/** Dictation only. Never fall back to a network recognizer or auto-submit a transcript. */
@CapacitorPlugin(name = "OfflineVoice", permissions = {
    @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO })
})
public class OfflineVoice extends Plugin {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private PluginCall pending;
    private volatile PluginCall requesting;
    private final Runnable timeout = () -> finish(null);

    // Called only on a direct tap in an editable field.
    @PluginMethod
    public void keyboard(PluginCall call) {
        ui.post(() -> {
            WebView web = getBridge().getWebView();
            if (web.isAttachedToWindow() && web.hasWindowFocus()) {
                web.requestFocus();
                InputMethodManager ime = getContext().getSystemService(InputMethodManager.class);
                if (ime != null) ime.showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
            }
            call.resolve();
        });
    }

    private boolean supported() {
        try {
            return Build.VERSION.SDK_INT >= 31 &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
        } catch (RuntimeException e) { return false; }
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", supported());
        call.resolve(result);
    }

    @PluginMethod
    public void listen(PluginCall call) {
        if (!supported()) { call.reject("unavailable"); return; }
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requesting = call;
            requestPermissionForAlias("mic", call, "afterPermission");
        } else ui.post(() -> start(call));
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (requesting != call) { call.reject("cancelled"); return; }
        requesting = null;
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            call.reject("permission"); return;
        }
        ui.post(() -> start(call));
    }

    private void start(PluginCall call) {
        if (!supported() || pending != null || getActivity().isFinishing() ||
                getActivity().isDestroyed()) {
            call.reject("unavailable"); return;
        }
        pending = call;
        try {
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle params) {}
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float rms) {}
                public void onBufferReceived(byte[] data) {}
                public void onEndOfSpeech() {}
                public void onPartialResults(Bundle partial) {}
                public void onEvent(int type, Bundle data) {}
                public void onError(int code) {
                    if (pending != call) return;
                    String reason = switch (code) {
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission";
                        case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED,
                             SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "language";
                        case SpeechRecognizer.ERROR_NO_MATCH,
                             SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "silent";
                        default -> "recognizer";
                    };
                    finish(null, reason);
                }
                public void onResults(Bundle data) {
                    if (pending != call) return;
                    ArrayList<String> words = data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    finish(words == null || words.isEmpty() ? null : words.get(0));
                }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "hi-IN"));
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            ui.postDelayed(timeout, 20000);
            recognizer.startListening(intent);
        } catch (RuntimeException e) { finish(null, "recognizer"); }
    }

    private void finish(String text) { finish(text, "silent"); }

    private void finish(String text, String reason) {
        PluginCall call = pending;
        pending = null;
        ui.removeCallbacks(timeout);
        if (recognizer != null) {
            SpeechRecognizer current = recognizer;
            recognizer = null;
            current.destroy();
        }
        if (call == null) return;
        if (text == null || text.trim().isEmpty()) { call.reject(reason); return; }
        JSObject result = new JSObject();
        result.put("text", text);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        requesting = null;
        ui.post(() -> { finish(null); call.resolve(); });
    }

    @Override protected void handleOnPause() { finish(null); }
    @Override protected void handleOnDestroy() { finish(null); }
}
