using System;
using System.Collections.Generic;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;
using System.Text;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed partial class Reader:Form {
    const string Origin="https://app.yanzhou.invalid/";
    const string RunKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string SettingsFile=Path.Combine(Program.Home,"notifications.json");
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=8000000};
    readonly WebView2 web=new WebView2();
    readonly NotifyIcon tray=new NotifyIcon();
    readonly Timer timer=new Timer{Interval=1000};
    readonly HttpClient client=new HttpClient(new HttpClientHandler{
        AllowAutoRedirect=false,AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate
    }){Timeout=TimeSpan.FromSeconds(12),MaxResponseContentBufferSize=2000000};
    bool ready,exiting,dailyPending;
    DateTime pendingSince;
    Preferences cfg=new Preferences();
    public class Preferences {
        public bool enabled=false, startup=false;
        public string time="08:00",last="",since="";
    }
    string Today { get {return DateTime.Now.ToString("yyyy-MM-dd");} }
    public Reader(string runtime,bool quiet) {
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit=6;
        CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
        if(File.Exists(SettingsFile))try {
            cfg=json.Deserialize<Preferences>(File.ReadAllText(SettingsFile))??new Preferences();
        } catch {cfg=new Preferences();}
        using(var key=Registry.CurrentUser.OpenSubKey(RunKey))
            cfg.startup=key!=null && key.GetValue("YanzhouReader")!=null;
        Text="研舟 · 每日研究简报";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(247,249,252);
        var area=Screen.PrimaryScreen.WorkingArea;
        double dpi;
        using(var g=CreateGraphics())dpi=g.DpiX/96.0;
        StartPosition=FormStartPosition.CenterScreen;
        Size=new Size(Math.Min((int)(1240*dpi),area.Width-40),Math.Min((int)(920*dpi),area.Height-44));
        MinimumSize=new Size(375,500);
        web.Dock=DockStyle.Fill;
        Controls.Add(web);
        tray.Icon=Icon;
        tray.Text="研舟 · 每日研究简报";
        tray.DoubleClick+=(s,e)=>Reveal(false);
        tray.BalloonTipClicked+=(s,e)=>Reveal(true);
        var menu=new ContextMenuStrip();
        menu.Items.Add("打开研舟",null,(s,e)=>Reveal(false));
        menu.Items.Add("退出",null,(s,e)=>{exiting=true;Close();});
        tray.ContextMenuStrip=menu;
        tray.Visible=cfg.enabled||quiet;
        client.DefaultRequestHeaders.UserAgent.ParseAdd("YanzhouReader/1.3");
        client.DefaultRequestHeaders.CacheControl=new System.Net.Http.Headers.CacheControlHeaderValue{NoCache=true};
        if(quiet) {ShowInTaskbar=false;Opacity=0;}
        Shown+=async (s,e)=>{
            if(quiet)Hide();
            try{await Initialize();}
            catch(Exception err){
                MessageBox.Show("无法载入研舟，请检查 Microsoft Edge WebView2 运行时。\n"+err.Message,Text);
                exiting=true;Close();
            }
        };
        timer.Tick+=(s,e)=>Tick();
        timer.Start();
    }
    async Task Initialize(){
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Home,"profile"));
        await web.EnsureCoreWebView2Async(env);
        var core=web.CoreWebView2;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsZoomControlEnabled=false;
        core.NewWindowRequested+=(s,e)=>e.Handled=true;
        core.NavigationStarting+=(s,e)=>{if(e.Uri!=Origin+"index.html")e.Cancel=true;};
        core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
        core.AddWebResourceRequestedFilter(Origin+"*",CoreWebView2WebResourceContext.All);
        core.WebResourceRequested+=(s,e)=>{
            string file=new Uri(e.Request.Uri).AbsolutePath.TrimStart('/');
            Stream data=file.IndexOf('/')<0?Program.Asset("web."+file):null;
            string mime=file.EndsWith(".js")?"application/javascript":file.EndsWith(".css")?"text/css":file.EndsWith(".json")?"application/json":"text/html";
            e.Response=data==null?env.CreateWebResourceResponse(null,404,"Missing",""):
                env.CreateWebResourceResponse(data,200,"OK","Content-Type: "+mime+"; charset=utf-8\r\nCache-Control: no-store");
        };
        core.WebMessageReceived+=Message;
#if SMOKE
        RunTests();
#endif
        core.Navigate(Origin+"index.html");
    }
    void Reveal(bool daily){
        ShowInTaskbar=true;Opacity=1;Show();
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Activate();
        if(daily&&ready)web.CoreWebView2.ExecuteScriptAsync("window.openDaily()");
    }
    void Persist(){
        string tmp=SettingsFile+".tmp";
        File.WriteAllText(tmp,json.Serialize(cfg));
        if(File.Exists(SettingsFile))File.Replace(tmp,SettingsFile,null);else File.Move(tmp,SettingsFile);
    }
    void Configure(Dictionary<string,object> msg){
        var at=(string)msg["time"];
        if(!System.Text.RegularExpressions.Regex.IsMatch(at,@"^([01]\d|2[0-3]):[0-5]\d$"))throw new ArgumentException();
        bool startup=(bool)msg["startup"];
#if !QA
        if(startup||cfg.startup){
            using(var key=Registry.CurrentUser.CreateSubKey(RunKey)) {
                if(startup)key.SetValue("YanzhouReader","\""+Application.ExecutablePath+"\" --tray");
                else key.DeleteValue("YanzhouReader",false);
            }
        }
#endif
        cfg.startup=startup;
        if(!cfg.enabled||cfg.time!=at)cfg.since=DateTime.Now.ToString("yyyy-MM-dd HH:mm");
        cfg.time=at;
        cfg.enabled=(bool)msg["enabled"];
        dailyPending=false;
        Persist();
        tray.Visible=cfg.enabled;
    }
    void Tick(){
        if(Program.Wake.WaitOne(0))Reveal(false);
        if(!cfg.enabled||cfg.last==Today)return;
        string due=Today+" "+cfg.time;
        if(string.CompareOrdinal(cfg.since,due)>0||string.CompareOrdinal(DateTime.Now.ToString("yyyy-MM-dd HH:mm"),due)<0)return;
        if(dailyPending && pendingSince.Date==DateTime.Today){
            if(DateTime.Now-pendingSince<TimeSpan.FromSeconds(15))return;
            Notify("研舟 · 今日简报","打开研舟，查看订阅期刊与会议的最新论文。");
            cfg.last=Today;dailyPending=false;Persist();return;
        }
        dailyPending=true;pendingSince=DateTime.Now;
        if(ready)web.CoreWebView2.ExecuteScriptAsync("window.onDaily()");
    }
    void Notify(string subject,string body){
#if SMOKE
        File.AppendAllText(Path.Combine(Program.Home,"delivered.txt"),subject+" "+body+"\n");
#else
        tray.Visible=true;
        tray.ShowBalloonTip(10000,subject,body.Length>180?body.Substring(0,177)+"…":body,ToolTipIcon.Info);
#endif
    }
    static Uri Check(string url,bool request){
        var uri=new Uri(url);
        if(uri.Scheme!="https"||!uri.IsDefaultPort||uri.UserInfo!="")throw new ArgumentException();
        bool good=request ? (
            (uri.Host=="api.openalex.org"&&(uri.AbsolutePath=="/works"||uri.AbsolutePath=="/sources"||
              uri.AbsolutePath.StartsWith("/works/https://doi.org/10.")))||
            (uri.Host=="api.crossref.org"&&(uri.AbsolutePath=="/works"||uri.AbsolutePath.StartsWith("/works/10.")||
              System.Text.RegularExpressions.Regex.IsMatch(uri.AbsolutePath,@"^/journals(/[0-9]{4}-[0-9]{3}[0-9X])?$")))||
            (uri.Host=="www.sciencedaily.com"&&uri.AbsolutePath.StartsWith("/rss/"))||
            (uri.Host=="openaccess.thecvf.com"&&uri.AbsolutePath.StartsWith("/content/")&&uri.AbsolutePath.EndsWith(".html"))||
            (uri.Host=="proceedings.mlr.press"&&uri.AbsolutePath.StartsWith("/v267/")&&uri.AbsolutePath.EndsWith(".html"))||
            (uri.Host=="api.github.com"&&uri.AbsolutePath=="/search/repositories")):
            (uri.Host=="doi.org"||uri.Host=="openalex.org"||uri.Host=="www.sciencedaily.com"||uri.Host=="github.com"||
             uri.Host=="openaccess.thecvf.com"||uri.Host=="proceedings.mlr.press");
        if(!good) throw new ArgumentException();
        return uri;
    }
    async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(e.Source!=Origin+"index.html")return;
        int id=0;bool ok=true;string data="";
        try{
            var msg=json.Deserialize<Dictionary<string,object>>(e.TryGetWebMessageAsString());
            id=(int)msg["id"];
            switch((string)msg["op"]){
                case "get":data=await client.GetStringAsync(Check((string)msg["url"],true));break;
                case "copy":Clipboard.SetText(Check((string)msg["url"],false).AbsoluteUri);break;
                case "open":Process.Start(new ProcessStartInfo(Check((string)msg["url"],false).AbsoluteUri){UseShellExecute=true});break;
                case "settings":data=json.Serialize(cfg);break;
                case "configure":Configure(msg);data=json.Serialize(cfg);break;
                case "ready":ready=true;Tick();break;
                case "test":Notify("研舟 · 测试通知","通知已送达。每天在这里查收你的研究简报。");break;
                case "daily":
                    if(dailyPending&&cfg.enabled&&cfg.last!=Today){
                        Notify((bool)msg["offline"]?"研舟 · 离线选读":"研舟 · 今日简报",(string)msg["title"]);
                        cfg.last=Today;Persist();
                    }
                    dailyPending=false;break;
                default:throw new ArgumentException();
            }
        }catch(Exception ex){ok=false;data="操作未完成，请检查网络或系统权限";
#if QA
          File.AppendAllText(Path.Combine(Program.Home,"issues.log"),ex.ToString()+"\n");
#else
          Debug.WriteLine(ex.Message);
#endif
        }
        if(!IsDisposed&&web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{id,ok,data}));
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
        if(!exiting&&cfg.enabled&&e.CloseReason==CloseReason.UserClosing){
            e.Cancel=true;Hide();return;
        }
        exiting=true;
        timer.Stop();tray.Visible=false;tray.Dispose();client.Dispose();
        base.OnFormClosing(e);
    }
}
