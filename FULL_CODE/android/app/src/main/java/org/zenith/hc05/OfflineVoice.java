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
    private String heard = "";
    private static final int PAUSE_MS = 1500, FINAL_MS = 600;
    private final Runnable timeout = () -> finish(heard);
    // The words stopped changing: the speaker has paused, so ask for the final text now.
    private final Runnable paused = this::endSpeech;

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
        heard = "";
        try {
            // Reused between taps, so only the first tap pays for connecting to the speech service.
            if (recognizer == null) recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle params) {
                    if (pending == call) notifyListeners("ready", new JSObject());
                }
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float rms) {}
                public void onBufferReceived(byte[] data) {}
                public void onEndOfSpeech() {}
                public void onEvent(int type, Bundle data) {}
                public void onPartialResults(Bundle partial) {
                    String text = first(partial);
                    if (pending != call || text.isEmpty() || text.equals(heard)) return;
                    heard = text;
                    JSObject data = new JSObject();
                    data.put("text", text);
                    notifyListeners("partial", data);
                    ui.removeCallbacks(paused);
                    ui.postDelayed(paused, PAUSE_MS);
                }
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
                    if (!"silent".equals(reason)) release();
                    finish(heard, reason);
                }
                public void onResults(Bundle data) {
                    if (pending != call) return;
                    String text = first(data);
                    finish(text.isEmpty() ? heard : text);
                }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "hi-IN"));
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, (long) PAUSE_MS);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, (long) PAUSE_MS);
            ui.postDelayed(timeout, 20000);
            recognizer.startListening(intent);
        } catch (RuntimeException e) { release(); finish(null, "recognizer"); }
    }

    private static String first(Bundle data) {
        ArrayList<String> words = data == null ? null : data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return words == null || words.isEmpty() || words.get(0) == null ? "" : words.get(0).trim();
    }

    // Final text normally follows at once. If the service is slow, use what was already heard.
    private void endSpeech() {
        if (pending == null || recognizer == null) return;
        recognizer.stopListening();
        ui.removeCallbacks(timeout);
        ui.postDelayed(timeout, heard.isEmpty() ? 1500 : FINAL_MS);
    }

    private void release() {
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
    }

    private void finish(String text) { finish(text, "silent"); }

    private void finish(String text, String reason) {
        PluginCall call = pending;
        pending = null;
        ui.removeCallbacks(timeout);
        ui.removeCallbacks(paused);
        if (call != null && recognizer != null) recognizer.cancel();
        if (call == null) return;
        if (text == null || text.trim().isEmpty()) { call.reject(reason); return; }
        JSObject result = new JSObject();
        result.put("text", text);
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        ui.post(() -> { endSpeech(); call.resolve(); });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        requesting = null;
        ui.post(() -> { finish(null); call.resolve(); });
    }

    @Override protected void handleOnPause() { finish(null); }
    @Override protected void handleOnDestroy() { finish(null); release(); }
}
