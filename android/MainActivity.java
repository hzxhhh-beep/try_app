package cn.yanzhou.reader;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    static final String HOME="https://app.yanzhou.invalid/index.html";
    final ExecutorService network=Executors.newFixedThreadPool(4);
    WebView web;
    JSONObject awaiting;
    boolean ready,openDaily;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Daily.channel(this);
        openDaily=Daily.OPEN.equals(getIntent().getAction());
        web=new WebView(this);
        android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
        frame.addView(web);
        if(Build.VERSION.SDK_INT>=35){
            frame.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                Uri uri=request.getUrl();
                String path=uri.getLastPathSegment();
                if("https".equals(uri.getScheme())&&"app.yanzhou.invalid".equals(uri.getAuthority())&&path!=null&&
                    path.matches("[a-z]+\\.(html|css|js|json)")&&uri.getPath().equals("/"+path)){
                    String mime=path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":
                        path.endsWith(".js")?"application/javascript":"application/json";
                    try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(path));}
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(new Bridge(),"Yanzhou");
        web.loadUrl(HOME);
    }
    @Override protected void onResume(){
        super.onResume();
        Daily.restore(this);
        if(ready)web.evaluateJavascript("window.refreshReminder?.()",null);
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        if(Daily.OPEN.equals(intent.getAction())){openDaily=true;deliver();}
    }
    void deliver(){
        if(ready&&openDaily){
            openDaily=false;
            web.evaluateJavascript("window.openDaily()",null);
        }
    }
    @Override public void onBackPressed() {
        if(!ready){super.onBackPressed();return;}
        web.evaluateJavascript("window.handleBack()",v->{if(!"true".equals(v))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){
        network.shutdownNow();
        web.removeJavascriptInterface("Yanzhou");
        web.destroy();web=null;
        super.onDestroy();
    }
    final class Bridge {
        @JavascriptInterface public void post(String raw) {
            if(raw==null||raw.length()>200000)return;
            try {
                JSONObject msg=new JSONObject(raw);
                if("get".equals(msg.optString("op"))){
                    network.submit(()->{
                        try{answer(msg,true,Network.get(msg.getString("url"),10000));}
                        catch(Exception err){answer(msg,false,"暂时无法连接来源");}
                    });
                }else runOnUiThread(()->process(msg));
            }catch(Exception ignored){}
        }
    }
    void answer(JSONObject msg,boolean success,String data){
        runOnUiThread(()->{
            if(web==null||!HOME.equals(web.getUrl()))return;
            String safe=JSONObject.quote(data).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
            web.evaluateJavascript("window.hostResult("+msg.optInt("id")+","+success+","+safe+")",null);
        });
    }
    String info()throws JSONException{
        SharedPreferences p=Daily.prefs(this);
        return new JSONObject().put("enabled",p.getBoolean("enabled",false))
            .put("next",p.getLong("next",0)).put("posted",p.getLong("posted",0))
            .put("last",p.getString("last","")).put("error",p.getString("error",""))
            .put("exact",Daily.exact(this)).put("precise",p.getBoolean("precise",false))
            .put("restricted",Build.VERSION.SDK_INT>=28&&getSystemService(ActivityManager.class).isBackgroundRestricted())
            .put("permitted",Daily.allowed(this)).put("time",p.getString("time","08:00")).toString();
    }
    void process(JSONObject msg){
        if(web==null||!HOME.equals(web.getUrl()))return;
        try{
            String op=msg.getString("op");
            boolean permission=op.equals("test")||(op.equals("configure")&&msg.optBoolean("enabled"));
            if(permission&&!Daily.allowed(this)) {
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&awaiting==null){
                    awaiting=msg;
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},12);return;
                }
                answer(msg,false,"请在系统设置中允许研舟发送通知");return;
            }
            String data="";
            switch(op){
                case "ready":ready=true;deliver();break;
                case "settings":data=info();break;
                case "featured":
                    SharedPreferences p=Daily.prefs(this);
                    data=java.time.LocalDate.now().toString().equals(p.getString("edition",""))?
                        p.getString("featured","[]"):"[]";
                    break;
                case "topics":
                    String ids=msg.getString("ids");
                    if(!ids.matches("[a-z]+(,[a-z]+){0,5}"))throw new IllegalArgumentException();
                    String excluded=msg.optString("excluded","");
                    if(!excluded.matches("[A-Z0-9,\\-]*"))throw new IllegalArgumentException();
                    JSONArray custom=msg.getJSONArray("custom"),preview=msg.getJSONArray("preview");
                    if(custom.length()>40||preview.length()>80)throw new IllegalArgumentException();
                    for(int i=0;i<custom.length();i++){
                        JSONObject j=custom.getJSONObject(i);
                        if(!j.getString("issn").matches("[0-9]{4}-[0-9]{3}[0-9X]")||
                           !j.getString("topic").matches("[a-z]+")||j.getString("name").length()>180)
                            throw new IllegalArgumentException();
                    }
                    Daily.prefs(this).edit().putString("topics",ids).putString("excluded",excluded)
                        .putString("custom",custom.toString()).putString("preview",preview.toString()).apply();
                    break;
                case "configure":
                    String time=msg.getString("time");
                    if(!time.matches("([01]\\d|2[0-3]):[0-5]\\d"))throw new IllegalArgumentException();
                    Daily.configure(this,msg.getBoolean("enabled"),time);data=info();break;
                case "exact":
                    if(Build.VERSION.SDK_INT>=31&&!Daily.exact(this)){
                        try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}
                        catch(ActivityNotFoundException missing){
                            answer(msg,false,"请在系统的特殊应用权限中开启「闹钟和提醒」");return;
                        }
                    }
                    break;
                case "appSettings":
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));break;
                case "test":Daily.test(this);break;
                case "permissions":
                    startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));break;
                case "open":
                    Uri url=Uri.parse(Network.check(msg.getString("url"),false).toASCIIString());
                    startActivity(new Intent(Intent.ACTION_VIEW,url).addCategory(Intent.CATEGORY_BROWSABLE));break;
                case "copy":
                    String link=Network.check(msg.getString("url"),false).toString();
                    getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("研舟",link));break;
                default:throw new IllegalArgumentException();
            }
            answer(msg,true,data);
        }catch(ActivityNotFoundException e){answer(msg,false,"没有找到浏览器，请复制链接后打开");}
        catch(Exception e){answer(msg,false,"操作失败，请检查设备设置");}
    }
    @Override public void onRequestPermissionsResult(int request,String[] perms,int[] results){
        super.onRequestPermissionsResult(request,perms,results);
        if(request==12&&awaiting!=null){
            JSONObject waiting=awaiting;awaiting=null;
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED&&Daily.allowed(this))process(waiting);
            else answer(waiting,false,"未获得通知权限，可在系统设置中重新开启");
        }
    }
}
