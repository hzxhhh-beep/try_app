package cn.yanzhou.reader;

import android.app.*;
import android.content.*;
import android.os.Bundle;
import java.time.*;
import java.time.format.DateTimeFormatter;

/** Only install on the isolated emulator. Exercises the production scheduler. */
public class AlarmTest extends Instrumentation {
    @Override public void onCreate(Bundle opts){super.onCreate(opts);start();}
    @Override public void onStart(){
        Context c=getTargetContext();
        Bundle result=new Bundle();
        try {
            if(!Daily.allowed(c))throw new IllegalStateException("notification permission missing");
            String target=LocalTime.now().plusSeconds(85).format(DateTimeFormatter.ofPattern("HH:mm"));
            SharedPreferences p=Daily.prefs(c);
            p.edit().putString("topics","cv").putString("excluded","ICCV,1057-7149,0920-5691").putBoolean("enabled",false)
                .remove("last").remove("skip").remove("posted").remove("featured").remove("edition").remove("custom").commit();
            Daily.configure(c,true,target);
            if(p.getLong("next",0)<=System.currentTimeMillis())throw new IllegalStateException("alarm not scheduled");
            result.putBoolean("exact",p.getBoolean("precise",false));
            result.putString("scheduled",target);
            result.putString("now",LocalTime.now().toString());
            finish(Activity.RESULT_OK,result);
        }catch(Exception ex){
            result.putString("error",ex.toString());
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
