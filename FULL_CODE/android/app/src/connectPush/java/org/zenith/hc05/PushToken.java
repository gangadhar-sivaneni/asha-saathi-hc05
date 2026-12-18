package org.zenith.hc05;
import com.getcapacitor.PluginCall;
import com.getcapacitor.JSObject;
import com.google.firebase.messaging.FirebaseMessaging;

/** Compiled only when the device's Firebase project configuration is present. */
public final class PushToken {
    public static void get(PluginCall call){
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task->{
            if(!task.isSuccessful()||task.getResult()==null){call.reject("Push token unavailable");return;}
            JSObject result=new JSObject();result.put("token",task.getResult());call.resolve(result);
        });
    }
}
