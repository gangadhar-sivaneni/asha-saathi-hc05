package org.zenith.hc05;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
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
    private final Runnable timeout = () -> finish(null);

    private boolean supported() {
        return Build.VERSION.SDK_INT >= 31 &&
            SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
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
            requestPermissionForAlias("mic", call, "afterPermission");
        } else afterPermission(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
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
                public void onError(int code) { if (pending == call) finish(null); }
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
        } catch (RuntimeException e) { finish(null); }
    }

    private void finish(String text) {
        PluginCall call = pending;
        pending = null;
        ui.removeCallbacks(timeout);
        if (recognizer != null) {
            SpeechRecognizer current = recognizer;
            recognizer = null;
            current.destroy();
        }
        if (call == null) return;
        if (text == null || text.trim().isEmpty()) { call.reject("no transcript"); return; }
        JSObject result = new JSObject();
        result.put("text", text);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        ui.post(() -> { finish(null); call.resolve(); });
    }

    @Override protected void handleOnPause() { finish(null); }
    @Override protected void handleOnDestroy() { finish(null); }
}
