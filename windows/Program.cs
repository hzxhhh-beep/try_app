using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;
using System.Security.Cryptography;
using System.Diagnostics;

[assembly: AssemblyTitle("研舟")]
[assembly: AssemblyProduct("研舟 · 每日研究简报")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

internal static class Program {
#if SMOKE
    public static readonly string Home = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"smoke");
    const string Instance = "Local\\YanzhouReaderSmoke";
#elif QA
    public static readonly string Home = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"qa-profile");
    const string Instance = "Local\\YanzhouReaderQA";
#else
    public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"YanzhouReader");
    const string Instance = "Local\\YanzhouReader";
#endif
    internal static EventWaitHandle Wake;
    internal static Stream Asset(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
    static byte[] Bytes(string name) {
        using (var s = Asset(name)) using (var ms = new MemoryStream()) { s.CopyTo(ms);return ms.ToArray(); }
    }
    static Assembly Resolve(object sender, ResolveEventArgs e) {
        string name = new AssemblyName(e.Name).Name;
        if (name!="Microsoft.Web.WebView2.Core" && name!="Microsoft.Web.WebView2.WinForms") return null;
        return Assembly.Load(Bytes(name+".dll"));
    }
    static string Hash(byte[] data) {
        using (var h=SHA256.Create()) return BitConverter.ToString(h.ComputeHash(data)).Replace("-","");
    }
    [STAThread] static void Main(string[] args) {
        bool created;
        bool quiet = Array.IndexOf(args,"--tray")>=0;
        using (var instance=new Mutex(true,Instance,out created)) {
            if (!created) {
                EventWaitHandle existing;
                if (!quiet && EventWaitHandle.TryOpenExisting(Instance+"Wake",out existing)) {
                    existing.Set();existing.Dispose();
                }
                return;
            }
            try {
                Wake=new EventWaitHandle(false,EventResetMode.AutoReset,Instance+"Wake");
                Directory.CreateDirectory(Home);
                AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
                var bytes=Bytes("WebView2Loader.dll");
                string dest=Path.Combine(Home, "runtime-"+Hash(bytes).Substring(0,12));
                Directory.CreateDirectory(dest);
                string dll=Path.Combine(dest,"WebView2Loader.dll");
                if (!File.Exists(dll)||Hash(File.ReadAllBytes(dll))!=Hash(bytes)) File.WriteAllBytes(dll,bytes);
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Start(dest,quiet);
            } catch(Exception e) {
                MessageBox.Show("启动失败，请检查 Microsoft Edge WebView2 运行时。\n"+e.Message,"研舟");
            }
        }
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Start(string runtime,bool quiet) { Application.Run(new Reader(runtime,quiet)); }
}
