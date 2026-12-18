using System;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using System.Windows.Forms;

internal sealed partial class Reader {
    string Result(string file){return Path.Combine(Program.Home,file);}
    async Task<string> Js(string s){return await web.CoreWebView2.ExecuteScriptAsync(s);}
    async Task Check(string name,string expr,int wait=5000) {
        Stopwatch sw=Stopwatch.StartNew();
        while(sw.ElapsedMilliseconds<wait) {
            var response=await Js("(()=>{try{return !!("+expr+")}catch(e){return false}})()");
            if(response=="true"){
                File.AppendAllText(Result("tests.txt"),"PASS "+name+"\n");return;
            }
            await Task.Delay(200);
        }
        throw new Exception(name+" did not pass");
    }
    async Task SavePreview(string name) {
        await Task.Delay(300);
        using(var s=File.Create(Result(name+".png")))
            await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,s);
    }
    async void RunTests(){
        try{
            Opacity=0;ShowInTaskbar=false;
            File.WriteAllText(Result("tests.txt"),"");
            File.WriteAllText(Result("delivered.txt"),"");
            cfg=new Preferences();
            await Check("WebView2 ready","typeof Feed==='object'&&topics.length>=21&&!document.querySelector('.splash')",22000);
            await Js("dismiss(); custom=[];attachCustom();selectTopics();draft=[];refreshChoice()");
            await Check("No empty subscription","$('.dock .primary').disabled");
            await SavePreview("topics");
            await Js("off=[];news=false;order='newest';featured=[];cache={};write('journalCache',{});saved=[];historyItems=[];for(const id of ['cv','ai','chip'])document.querySelector('.choice[data-id='+id+']').click();$('.dock .primary').click()");
            await Check("Interests persisted","read('topics',[]).length===3");
            await Check("Data retrieval completed","!loading&&results.length>0",95000);
            File.AppendAllText(Result("tests.txt"),"Sources "+await Js("Object.keys(cache)")+"\n");
            await Check("Live journals, conferences and projects","['paper','repo'].every(k=>searchIndex.some(i=>i.kind===k&&i.origin==='online'))&&results.some(i=>i.venue==='CVPR')");
            await Check("Timeline starts with newest paper","results.every(F.scholarly)&&results.every((i,n)=>!n||F.timelineDate(results[n-1])>=F.timelineDate(i))&&$('.list article').dataset.i==='0'&&$('.list article time').dateTime===F.timelineDate(results[0])");
            await Check("No artificial new papers on first sync","!$('.newBadge')&&!$('.newCount')&&$('.latest time').textContent===dateLabel({date:F.chronological(results,'published')[0].date})");
            await Check("No duplicate URLs","new Set(results.map(x=>x.url)).size===results.length");
            await SavePreview("home");
            await Js("$('.more').click()");
            await Check("More papers keep global order","limit===64&&F.timelineDate(results[0])>=F.timelineDate(results[63])&&document.querySelectorAll('.list article').length===64");
            await Js("$('#order').value='oldest';$('#order').dispatchEvent(new Event('change',{bubbles:true}))");
            await Check("Oldest order saved","read('paperOrder')==='oldest'&&results[0].date.slice(0,4)<=results[results.length-1].date.slice(0,4)");
            await Js("$('#order').value='newest';$('#order').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.tab[data-id=paper]').click()");
            await Check("Latest journal first","results.every(i=>i.kind==='paper')&&results[0].url===F.chronological(searchIndex.filter(i=>i.kind==='paper'))[0].url");
            await Js("$('#order').value='published';$('#order').dispatchEvent(new Event('change',{bubbles:true}))");
            await Check("Strict publication date order","results[0].date===searchIndex.filter(i=>i.kind==='paper').map(i=>i.date).sort().pop()");
            await Js("$('#order').value='newest';$('#order').dispatchEvent(new Event('change',{bubbles:true}))");
            await Js("document.querySelector('.tab[data-id=conf]').click();view(results.find(i=>i.venue==='CVPR'))");
            await Check("CVPR publication with PDF","detail.venue==='CVPR'&&!!$('.panel [data-act=pdf]')");
            await Task.Delay(2600);
            await SavePreview("details");
            await Js("dismiss();toPage('home');venuePanel()");
            await SavePreview("sources");
            await Js("$('.importBox').open=true;$('#journalQuery').value='0031-3204';$('.lookup button').click()");
            await Check("Reject invalid ISSN","$('#lookupResults').textContent.includes('校验')");
            await Js("$('#journalQuery').value='0031-3203';$('.lookup button').click()");
            await Check("ISSN lookup or direct entry","!!$('#lookupResults button')",55000);
            await SavePreview("import");
            await Js("$('#lookupResults button').click();saveVenues()");
            await Check("Persist imported subscription","read('customJournals',[]).length===1&&activeJobs().some(v=>v.key==='journal/0031-3203')");
            await Check("Imported journal checked","!loading&&!!cache['journal/0031-3203']",55000);
            await Js("venuePanel();$('[data-act=removeJournal]').click();dismiss();venuePanel()");
            await Check("Cancel import edits","!!$('[data-act=removeJournal]')");
            await Js("$('[data-act=removeJournal]').click();saveVenues()");
            await Check("Remove custom source","!read('customJournals',[]).length&&!activeJobs().some(v=>v.key==='journal/0031-3203')");
            await Js("view({...results[0],summary:'Current systems struggle to capture motion. We propose a method for estimating motion. Experiments show a gain of 4.2% over the baseline.'})");
            await Check("Contribution and evidence cards","document.querySelectorAll('.evidence').length===3&&$('.evidence mark').textContent==='4.2%'");
            await Js("$('.fullText summary').click()");
            await Check("Read full abstract","$('.fullText').open&&$('.fullText p').textContent===detail.summary");
            await Js("dismiss();venuePanel()");
            await Js("$('.presets [data-id=ieee]').click();saveVenues()");
            await Check("IEEE only","results.some(i=>i.kind==='paper')&&results.every(i=>i.kind==='repo'||i.source.startsWith('IEEE Transactions'))");
            await Js("venuePanel();$('.presets [data-id=clear]').click();$('.venue input[value=CVPR]').checked=true;saveVenues()");
            await Check("CVPR only, year precision and static source label","results.length===4042&&results.every(i=>i.venue==='CVPR'&&i.date==='2026')&&$('.state').textContent.includes('会议索引')");
            await Js("$('.search input').value='CVPR';$('.search input').dispatchEvent(new Event('input'))");
            await Check("Search proceedings beyond today","results.length===4042&&results.every(i=>i.venue==='CVPR')&&document.querySelectorAll('article').length===32");
            await Js("$('.more').click()");
            await Check("Search load more","document.querySelectorAll('article').length===64");
            await Js("clearFilters();shell()");
            await Js("venuePanel();$('.presets [data-id=all]').click();saveVenues()");
            await Check("Restore journals","!loading&&results.some(i=>i.kind==='paper')",90000);
            await Js("const testJob=activeJobs().find(v=>v.k==='paper'&&cache[v.key]?.time); const testEntry=cache[testJob.key]; testEntry.additions=[F.identity(testEntry.items[0])];renderFeed();$('.newCount').click()");
            await Check("New items filter","onlyNew&&results.length===1&&results[0].kind==='paper'");
            await Js("$('.exitFilter').click();testEntry.additions=[];testEntry.failedAt=Date.now();searchIndex=null;renderFeed()");
            await Check("Earlier success does not mask failed retry","$('.state.warn')&&$('.state').textContent.includes('检查失败')&&results.some(i=>i.origin==='cached')");
            await Js("delete testEntry.failedAt;searchIndex=null;clearFilters();renderFeed();$('#order').value='daily';$('#order').dispatchEvent(new Event('change',{bubbles:true}))");
            await Check("Daily selection remains available","!!document.querySelector('[data-act=round]')&&results.some(i=>i.kind==='repo')");
            await Js("$('#order').value='newest';$('#order').dispatchEvent(new Event('change',{bubbles:true}))");
            await Js("document.querySelector('.tab[data-id=repo]').click()");
            await Check("Repository tab","results.length>0&&results.every(i=>i.kind==='repo'&&i.url.startsWith('https://github.com/'))");
            await Js("saved=[];historyItems=[];$('article .mark').click();$('article').click()");
            await Check("Bookmark, detail, history","saved.length===1&&historyItems.length===1&&modal==='detail'&&saved[0].url===detail.url");
            await Js("window.handleBack();toPage('save')");
            await Check("Saved page","results.length===1&&results[0].url===saved[0].url");
            await Js("toPage('home');$('.unread').click()");
            await Check("Unread filter","results.every(i=>i.url!==saved[0].url)");
            await Js("$('.search input').value='does-not-match-zozo-8393';$('.search input').dispatchEvent(new Event('input'))");
            await Check("Empty search","results.length===0&&!!$('.blank')");
            await Js("$('.blank button').click();$('.bar [data-act=settings]').click()");
            await Check("Notification settings","!!$('#enabled')");
            await Js("$('#enabled').checked=true;$('#time').value='00:00';$('.actions .primary').click()");
            await Check("Time saved","!modal&&settings.enabled&&settings.time==='00:00'");
            cfg.last="";cfg.since=DateTime.Now.AddDays(-1).ToString("yyyy-MM-dd HH:mm");
            Tick();
            for(int i=0;i<80&&cfg.last!=Today;i++)await Task.Delay(250);
            Tick();
            await Task.Delay(800);
            if(File.ReadAllLines(Result("delivered.txt")).Length!=1||cfg.last!=Today)throw new Exception("scheduled notification failed");
            File.AppendAllText(Result("tests.txt"),"PASS one scheduled notification per day\n");
            cfg.last="";dailyPending=true;pendingSince=DateTime.Now.AddSeconds(-16);
            Tick();Tick();
            if(File.ReadAllLines(Result("delivered.txt")).Length!=2||cfg.last!=Today)throw new Exception("fallback failed");
            File.AppendAllText(Result("tests.txt"),"PASS local notification when renderer stalls\n");
            await Js("toPage('home');$('.bar [data-act=settings]').click()");
            await Check("Reopen settings","!!$('#enabled')&&$('#enabled').checked");
            await Js("$('#enabled').checked=false;$('.actions .primary').click()");
            await Check("Notification opt out","!modal&&!settings.enabled");
            await Js("prefs=['robot'];off=[];featured=[];clearFilters();topic='robot';kind='';order='newest';shell();write('attempt',0);refresh(true,true)");
            await Check("Robotics refresh finished","!loading&&activeJobs().every(j=>cache[j.key])",90000);
            await Js("window.firstRobot=$('.list article h3').textContent;window.firstStamp=$('.list article time').dateTime");
            await Check("Robotics first article not hidden by banner","$('.list article').dataset.i==='0'&&firstStamp===F.timelineDate(results[0])&&firstRobot===results[0].title");
            File.AppendAllText(Result("tests.txt"),"Robotics "+await Js("JSON.stringify(activeJobs().filter(j=>j.j).map(j=>{const e=cache[j.key];return [j.key,e.publication,e.registrations,e.items?.length,e.items?.[0]?.date,e.items?.[0]?.registered]}))")+"\n");
            await SavePreview("robot");
            await Js("$('.tab[data-id=paper]').click()");
            await Check("All and journal tabs agree on newest robotics paper","$('.list article h3').textContent===firstRobot&&$('.list article time').dateTime===firstStamp");
            await Js("sources()");
            await SavePreview("robot-sources");
            await Js("dismiss();const demo=results[0];const sample={...demo,date:'2026-12-15',registered:'',title:'A2CFlow'};cache={};featured=[];searchIndex=[sample,{...sample,date:'2026-12-12',title:'Older article',url:'https://doi.org/10.1109/older'}];kind='';renderFeed()");
            await Check("Reproduce 15 vs 12: all papers starts on 15","$('.list article h3').textContent==='A2CFlow'&&$('.list article time').dateTime==='2026-12-15'&&document.querySelectorAll('.list article').length===2");
            await Js("$('.tab[data-id=paper]').click()");
            await Check("Reproduce 15 vs 12: journals starts on 15","$('.list article h3').textContent==='A2CFlow'&&$('.list article time').dateTime==='2026-12-15'");
            File.AppendAllText(Result("tests.txt"),"DONE\n");
        }catch(Exception ex){File.AppendAllText(Result("tests.txt"),"FAIL "+ex.ToString());}
        finally{exiting=true;Close();}
    }
}
