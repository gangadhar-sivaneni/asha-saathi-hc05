package org.zenith.hc05;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Locale;

@CapacitorPlugin(name="ConnectTools", permissions={
  @Permission(alias="location",strings={Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION}),
  @Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class ConnectTools extends Plugin {
  private final Handler ui = new Handler(Looper.getMainLooper());
  private LocationManager lm;
  private LocationListener listener;
  private PluginCall locating;
  private TextToSpeech speech;
  private PluginCall speaking;
  private boolean voiceReady;
  private final Runnable timeout = () -> finishLocation(null);
  private boolean hasLocation() {
    return getContext().checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED
      || getContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
  }
  private void launch(PluginCall call,Intent intent){
    ui.post(()->{try{getContext().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));call.resolve();}catch(Exception e){call.reject("No compatible application");}});
  }
  private String number(PluginCall call){String s=call.getString("number","");return s.matches("\\+?[0-9]{2,15}")?s:null;}
  @PluginMethod public void dial(PluginCall call){
    String n=number(call);if(n==null){call.reject("Invalid number");return;}
    launch(call,new Intent(Intent.ACTION_DIAL,Uri.fromParts("tel",n,null)));
  }
  @PluginMethod public void sms(PluginCall call){
    String n=number(call);if(n==null){call.reject("Invalid number");return;}
    Intent i=new Intent(Intent.ACTION_SENDTO,Uri.fromParts("smsto",n,null));
    i.putExtra("sms_body",call.getString("text",""));launch(call,i);
  }
  @PluginMethod public void map(PluginCall call){
    Double lat=call.getDouble("lat"),lon=call.getDouble("lon");
    if(lat==null||lon==null||!Double.isFinite(lat)||!Double.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){call.reject("Invalid coordinates");return;}
    launch(call,new Intent(Intent.ACTION_VIEW,Uri.parse("geo:"+lat+","+lon+"?q="+lat+","+lon)));
  }
  @PluginMethod public void pushToken(PluginCall call){
    try{Class.forName("org.zenith.hc05.PushToken");}catch(ClassNotFoundException e){call.reject("Firebase not configured in this APK");return;}
    if(android.os.Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED)
      requestPermissionForAlias("notifications",call,"afterNotifications");
    else registerToken(call);
  }
  @PermissionCallback private void afterNotifications(PluginCall call){
    if(getPermissionState("notifications")!=PermissionState.GRANTED){call.reject("Notifications denied");return;}
    registerToken(call);
  }
  private void registerToken(PluginCall call){
    try{Class.forName("org.zenith.hc05.PushToken").getMethod("get",PluginCall.class).invoke(null,call);}
    catch(Exception e){call.reject("Firebase registration unavailable");}
  }
  @PluginMethod public void locate(PluginCall call){
    if(!hasLocation())requestPermissionForAlias("location",call,"afterPermission");
    else ui.post(()->findLocation(call));
  }
  @PermissionCallback private void afterPermission(PluginCall call){
    if(!hasLocation()){call.reject("Permission denied");return;}ui.post(()->findLocation(call));
  }
  private void findLocation(PluginCall call){
    if(locating!=null){call.reject("Location already requested");return;}
    locating=call;lm=getContext().getSystemService(LocationManager.class);
    listener=new LocationListener(){
      public void onLocationChanged(Location l){if(System.currentTimeMillis()-l.getTime()<30000)finishLocation(l);}
      public void onProviderEnabled(String p){}
      public void onProviderDisabled(String p){}
      public void onStatusChanged(String p,int s,Bundle b){}
    };
    boolean started=false;
    for(String p:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
      try{if(lm!=null&&lm.isProviderEnabled(p)){lm.requestLocationUpdates(p,0,0,listener,Looper.getMainLooper());started=true;}}catch(Exception ignored){}
    }
    if(!started){finishLocation(null);return;}ui.postDelayed(timeout,15000);
  }
  private void finishLocation(Location l){
    ui.removeCallbacks(timeout);if(lm!=null&&listener!=null)try{lm.removeUpdates(listener);}catch(Exception ignored){}
    listener=null;PluginCall call=locating;locating=null;if(call==null)return;
    if(l==null){call.reject("Location unavailable");return;}
    JSObject data=new JSObject();data.put("lat",l.getLatitude());data.put("lon",l.getLongitude());data.put("accuracy",l.getAccuracy());call.resolve(data);
  }
  @PluginMethod public void speak(PluginCall call){
    ui.post(()->{
      if(speaking!=null){call.reject("Speech initialising");return;}
      if(voiceReady){say(call);return;}
      speaking=call;
      speech=new TextToSpeech(getContext(),status->ui.post(()->{
        PluginCall pending=speaking;speaking=null;
        voiceReady=status==TextToSpeech.SUCCESS;
        if(pending==null)return;
        if(voiceReady)say(pending);else pending.reject("Offline voice unavailable");
      }));
    });
  }
  private void say(PluginCall call){
    String text=call.getString("text","");String language=call.getString("language","en-IN");
    if(text.isEmpty()||text.length()>1000){call.reject("Invalid speech text");return;}
    Locale locale=Locale.forLanguageTag(language);Voice chosen=null;
    if(speech.getVoices()!=null)for(Voice v:speech.getVoices())
      if(!v.isNetworkConnectionRequired()&&v.getLocale().getLanguage().equals(locale.getLanguage())&&
        (v.getFeatures()==null||!v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))){chosen=v;break;}
    if(chosen==null){call.reject("Offline voice unavailable");return;}
    if(speech.setVoice(chosen)!=TextToSpeech.SUCCESS||speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,"asha-connect")!=TextToSpeech.SUCCESS){call.reject("Offline speech failed");return;}
    call.resolve();
  }
  @Override protected void handleOnPause(){ui.post(()->{finishLocation(null);if(speech!=null)speech.stop();});}
  @Override protected void handleOnDestroy(){ui.post(()->{finishLocation(null);if(speech!=null)speech.shutdown();});}
}
