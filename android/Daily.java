package cn.yanzhou.reader;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.text.Html;
import org.json.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

public final class Daily extends BroadcastReceiver {
    static final String ALARM="cn.yanzhou.reader.DAILY";
    static final String OPEN="cn.yanzhou.reader.OPEN_DAILY";
    static final String CHANNEL="research";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("reminders",Context.MODE_PRIVATE);}
    static void channel(Context c) {
        NotificationManager m=c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL,"每日研究简报",NotificationManager.IMPORTANCE_DEFAULT));
    }
    static boolean allowed(Context c){
        NotificationManager m=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=m.getNotificationChannel(CHANNEL);
        return m.areNotificationsEnabled()&&(ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static boolean exact(Context c){
        return android.os.Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static PendingIntent alarm(Context c,int id){
        return PendingIntent.getBroadcast(c,id,new Intent(c,Daily.class).setAction(ALARM),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    static void configure(Context c,boolean enabled,String time){
        SharedPreferences p=prefs(c);
        SharedPreferences.Editor edit=p.edit();
        if(enabled&&(!p.getBoolean("enabled",false)||!time.equals(p.getString("time",""))))
            edit.putString("skip",ReminderPlan.skipOnSave(ZonedDateTime.now(),time));
        // Persist before registering the alarm. The process may be killed immediately.
        if(!edit.putBoolean("enabled",enabled).putString("time",time).commit())
            throw new IllegalStateException("Cannot persist reminder");
        schedule(c);
    }
    static void schedule(Context c){
        AlarmManager manager=c.getSystemService(AlarmManager.class);
        PendingIntent primary=alarm(c,18),backup=alarm(c,19);
        SharedPreferences p=prefs(c);
        if(!p.getBoolean("enabled",false)){
            manager.cancel(primary);manager.cancel(backup);
            p.edit().remove("next").remove("error").apply();return;
        }
        ReminderPlan plan=new ReminderPlan(ZonedDateTime.now(),p.getString("time","08:00"),
            p.getString("last",""),p.getString("skip",""));
        boolean precise=exact(c);
        try{
            // A separate inexact alarm survives revocation of exact-alarm access.
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,plan.next+(precise?900000L:0),backup);
            if(precise){
                try{manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,plan.next,primary);}
                catch(SecurityException denied){
                    precise=false;
                    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,plan.next,backup);
                }
            }
            if(!precise)manager.cancel(primary);
            p.edit().putLong("next",plan.next).putBoolean("precise",precise).remove("error").commit();
        }catch(RuntimeException ex){
            p.edit().remove("next").putString("error","系统未接受定时任务，请检查后台权限并重新保存").apply();
        }
        if(plan.due&&allowed(c)){
            // Never depend on network, a running WebView or a worker finishing to post.
            try {dispatch(c,plan.day,false);}
            catch(Exception e){android.util.Log.w("Yanzhou","Local digest unavailable",e);}
            if(!plan.day.equals(p.getString("last",""))){
                try{
                    c.getSystemService(NotificationManager.class).notify(2,notification(c,false)
                      .setContentTitle("研舟 · 今日简报").setContentText("打开研舟，查看订阅期刊与会议的最新论文。").build());
                    markSent(p,plan.day);
                }catch(RuntimeException e){p.edit().putString("error","系统未接受通知，请检查通知权限").apply();}
            }
        }
    }
    static void restore(Context c){
        if(prefs(c).getBoolean("enabled",false))schedule(c);
    }
    static void markSent(SharedPreferences p,String day){
        p.edit().putString("last",day).putLong("posted",System.currentTimeMillis()).commit();
    }
    static Notification.Builder notification(Context c,boolean test) {
        channel(c);
        Intent open=new Intent(c,MainActivity.class).setAction(test?Intent.ACTION_MAIN:OPEN);
        PendingIntent pi=PendingIntent.getActivity(c,test?1:2,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.notify)
            .setColor(Color.rgb(49,90,214)).setAutoCancel(true).setContentIntent(pi)
            .setVisibility(Notification.VISIBILITY_PRIVATE);
    }
    static void test(Context c){
        c.getSystemService(NotificationManager.class).notify(1,notification(c,true)
          .setContentTitle("研舟 · 测试通知").setContentText("通知已送达。每天在这里查收你的研究简报。").build());
    }
    @Override public void onReceive(Context c,Intent event){
        SharedPreferences p=prefs(c);
        String date=LocalDate.now().toString();
        boolean already=date.equals(p.getString("last",""));
        schedule(c);
        if(already||!ALARM.equals(event.getAction())||!date.equals(p.getString("last","")))return;
        PendingResult done=goAsync();
        Context app=c.getApplicationContext();
        new Thread(()->{
            try {dispatch(app,date,true);}
            catch(Exception ignored) { /* The local digest was already posted. */ }
            finally {done.finish();}
        },"DailyDigest").start();
    }
    static String text(String raw){
        String s=raw.replace("<![CDATA[","").replace("]]>","");
        return Html.fromHtml(s,Html.FROM_HTML_MODE_LEGACY).toString().replaceAll("\\s+"," ").trim();
    }
    static String timelineDate(JSONObject item){
        String date=item.optString("date"),registered=item.optString("registered");
        return date.length()<10&&registered.length()==10&&registered.startsWith(date)?registered:date;
    }

    static JSONObject live(JSONObject source,JSONObject t,LocalDate date)throws Exception{
        JSONObject row=new JSONObject().put("topic",t.getString("id")).put("origin","online");
        if(source==null){
            String url="https://api.github.com/search/repositories?q=topic:"+t.getString("tag")+"+stars:%3E20+archived:false+pushed:%3E"+date.minusDays(45)+"&sort=stars&order=desc&per_page=10";
            JSONArray entries=new JSONObject(Network.get(url,3900)).getJSONArray("items");
            JSONObject i=entries.getJSONObject((int)(date.toEpochDay()%entries.length()));
            row.put("title",i.getString("full_name")).put("url",i.getString("html_url"))
                .put("date",i.getString("pushed_at").substring(0,10)).put("source","GitHub").put("kind","repo")
                .put("stars",i.optInt("stargazers_count")).put("lang",i.optString("language",""))
                .put("summary",i.optString("description",""));
        }else{
            String issn=source.getString("issn");
            String url="https://api.openalex.org/works?filter=primary_location.source.issn:"+issn+
                ",is_retracted:false,has_doi:true,type:article%7Creview,from_publication_date:"+date.minusDays(500)+
                ",to_publication_date:"+date+"&sort=publication_date:desc&select=title,doi,publication_date,primary_location,authorships,type&per_page=6";
            JSONArray entries=new JSONObject(Network.get(url,3900)).getJSONArray("results");
            for(int k=0;k<entries.length();k++){
                JSONObject i=entries.getJSONObject(k);
                String title=text(i.getString("title"));
                JSONObject resolved=i.getJSONObject("primary_location").getJSONObject("source");
                String sid=resolved.getString("id");
                boolean matches=sid.equals("https://openalex.org/"+source.optString("id"));
                if(!matches&&source.optBoolean("custom")&&"journal".equals(resolved.optString("type"))){
                    JSONArray codes=resolved.optJSONArray("issn");
                    for(int n=0;codes!=null&&n<codes.length();n++)if(issn.equals(codes.optString(n)))matches=true;
                }
                if(!matches||title.length()<=17||
                    !i.optString("type").matches("article|review")||
                    title.matches("(?i)^(correction|erratum|editorial|reply to|preface|retract|contents|cover image|publisher|author correction|front matter|obituary|in memoriam|expression of concern).*")||
                    !i.getString("doi").startsWith("https://doi.org/10.")||i.getString("doi").contains("arxiv."))continue;
                JSONArray authors=i.getJSONArray("authorships");
                if(authors.length()==0)continue;
                StringJoiner by=new StringJoiner(", ");
                for(int a=0;a<Math.min(authors.length(),4);a++)
                    by.add(authors.getJSONObject(a).getJSONObject("author").getString("display_name"));
                row.put("title",title).put("url",i.getString("doi")).put("by",by.toString())
                    .put("date",i.getString("publication_date")).put("source",source.getString("name"))
                    .put("venue",issn).put("kind","paper");
                break;
            }
        }
        Network.check(row.getString("url"),false);
        return row;
    }
    static void dispatch(Context c,String today,boolean update)throws Exception {
        LocalDate date=LocalDate.parse(today);
        SharedPreferences p=prefs(c);
        String ids=p.getString("topics",""),excluded=p.getString("excluded","");
        if(ids.isEmpty())return;
        List<String> disabled=Arrays.asList(excluded.split(","));
        List<String> selected=Arrays.asList(ids.split(","));
        JSONObject catalog=new JSONObject();
        JSONArray topics=new JSONArray(Network.asset(c,"topics.json"));
        String extra=p.getString("custom","[]");
        JSONArray custom=new JSONArray(extra);
        LinkedHashMap<String,String> owners=new LinkedHashMap<>();
        Map<String,JSONObject> journals=new LinkedHashMap<>();
        List<String> conf=new ArrayList<>();
        for(int n=0;n<topics.length();n++){
            JSONObject topic=topics.getJSONObject(n);
            String id=topic.getString("id");
            if(!selected.contains(id))continue;
            catalog.put(id,topic);
            JSONArray js=topic.getJSONArray("journals"),cs=topic.getJSONArray("confs");
            for(int k=0;k<custom.length();k++){
                JSONObject j=custom.getJSONObject(k);
                if(id.equals(j.optString("topic")))js.put(j);
            }
            for(int k=0;k<js.length();k++){
                JSONObject j=js.getJSONObject(k);
                String code=j.getString("issn");
                if(disabled.contains(code))continue;
                journals.put(code,j);owners.put(code,id);
            }
            for(int k=0;k<cs.length();k++){
                String code=cs.getString(k);
                if(disabled.contains(code)||conf.contains(code))continue;
                conf.add(code);owners.put(code,id);
            }
        }
        if(owners.isEmpty())return;
        int day=(int)date.toEpochDay();
        List<String> js=new ArrayList<>(journals.keySet());
        List<String> all=new ArrayList<>(owners.keySet());
        String one=js.isEmpty()?conf.get(day%conf.size()):js.get(day%js.size());
        String two=conf.isEmpty()?all.get((day+1)%all.size()):conf.get((day+(js.isEmpty()?1:0))%conf.size());
        String repoTopic=selected.get(day%selected.size());
        Map<String,List<JSONObject>> pools=new HashMap<>();
        for(String key:Arrays.asList(one,two,"repo"))pools.put(key,new ArrayList<>());
        JSONArray cached=new JSONArray(p.getString("preview","[]"));
        for(int k=0;k<cached.length();k++){
            JSONObject item=cached.getJSONObject(k);
            String v=item.optString("venue");
            if(!journals.containsKey(v)||!pools.containsKey(v)||timelineDate(item).compareTo(today)>0)continue;
            Network.check(item.getString("url"),false);
            item.put("origin","cached").put("topic",owners.get(v));
            pools.get(v).add(item);
        }
        for(String file:Arrays.asList("papers.json","seed.json")){
            JSONArray source=new JSONArray(Network.asset(c,file));
            for(int k=0;k<source.length();k++){
                JSONObject row=source.getJSONObject(k);
                String v=row.optString("venue");
                if("repo".equals(row.optString("kind"))&&repoTopic.equals(row.optString("topic")))v="repo";
                if(!pools.containsKey(v))continue;
                if(timelineDate(row).compareTo(today)>0)continue;
                row.put("origin","conf".equals(row.optString("kind"))?"archive":"seed");
                if(!v.equals("repo"))row.put("topic",owners.get(v));
                pools.get(v).add(row);
            }
        }
        JSONObject[] rows=new JSONObject[3];
        String[] codes={one,two,"repo"};
        List<Callable<JSONObject>> tasks=new ArrayList<>();
        for(int k=0;k<3;k++){
            String key=codes[k];
            List<JSONObject> pool=pools.get(key);
            if(!pool.isEmpty())rows[k]=pool.get("cached".equals(pool.get(0).optString("origin"))?0:(day*5+k)%pool.size());
            JSONObject topic=catalog.getJSONObject("repo".equals(key)?repoTopic:owners.get(key));
            if(!update||conf.contains(key)||(k==1&&one.equals(two)))tasks.add(()->null);
            else tasks.add(()->live(journals.get(key),topic,date));
        }
        if(update){
        ExecutorService workers=Executors.newFixedThreadPool(3);
        List<Future<JSONObject>> values;
        try{values=workers.invokeAll(tasks,4500,TimeUnit.MILLISECONDS);}
        finally{workers.shutdownNow();}
        for(int k=0;k<3;k++)try{
            JSONObject s=values.get(k).get();
            if(s!=null&&(rows[k]==null||timelineDate(s).compareTo(timelineDate(rows[k]))>=0))rows[k]=s;
        }catch(Exception ignored){}
        }
        if(!allowed(c)||!p.getBoolean("enabled",false)||!ids.equals(p.getString("topics",""))||
            !extra.equals(p.getString("custom","[]"))||!excluded.equals(p.getString("excluded",""))||
            !today.equals(LocalDate.now().toString())||update!=today.equals(p.getString("last","")))return;
        if(update){
            boolean active=false;
            for(android.service.notification.StatusBarNotification note:c.getSystemService(NotificationManager.class).getActiveNotifications())
                if(note.getId()==2)active=true;
            if(!active)return;
        }
        Notification.InboxStyle style=new Notification.InboxStyle();
        JSONArray featured=new JSONArray();
        Set<String> seen=new HashSet<>();
        for(JSONObject row:rows){
            if(row==null||!seen.add(row.getString("url")))continue;
            String name=row.getString("source");
            if("conf".equals(row.getString("kind")))name+=" "+row.getString("date").substring(0,4);
            if(name.startsWith("IEEE Transactions on ")){
                StringBuilder shortName=new StringBuilder("IEEE T");
                for(String part:name.substring(21).split("[ -]")){
                    if(!part.isEmpty()&&Character.isUpperCase(part.charAt(0)))shortName.append(part.charAt(0));
                }
                name=name.contains("Very Large")?"IEEE TVLSI":shortName.toString();
            }
            style.addLine(name+" · "+row.getString("title"));
            featured.put(row);
        }
        if(featured.length()==0||"repo".equals(featured.getJSONObject(0).getString("kind")))return;
        JSONObject lead=featured.getJSONObject(0);
        p.edit().putString("featured",featured.toString()).putString("edition",today).commit();
        c.getSystemService(NotificationManager.class).notify(2,notification(c,false)
            .setOnlyAlertOnce(update)
            .setContentTitle("研舟 · "+catalog.getJSONObject(lead.getString("topic")).getString("name")+"研究简报")
            .setContentText(lead.getString("title")).setStyle(style).build());
        if(!update)markSent(p,today);
    }
}
