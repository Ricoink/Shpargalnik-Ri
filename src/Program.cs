using System;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Threading;
using System.Windows.Media;
using System.Linq;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;
using Forms=System.Windows.Forms;

sealed class Program : Application {
    const string Title="Шпаргальник МатАнализ", Origin="https://study.local/";
    readonly Window main=new(){Title=Title,Width=1230,Height=830,MinWidth=740,MinHeight=570,WindowStartupLocation=WindowStartupLocation.CenterScreen,Background=Brushes.White};
    readonly WebView2 web=new();
    readonly DispatcherTimer timer=new(){Interval=TimeSpan.FromSeconds(1)};
    readonly DispatcherTimer dismiss=new();
    readonly string folder;
    readonly bool test,background,loadCourse;
    readonly string? pack;
    readonly EventWaitHandle? wake;
    Storage db=null!;
    CoreWebView2Environment env=null!;
    Forms.NotifyIcon? tray;
    WebView2CompositionControl? popup;
    Window? bubble;
    bool closing,locked,resume,loaded,openingPopup,preview;
    string noticeBlock="",epoch="";
    readonly string testRoot=Path.Combine(Environment.CurrentDirectory,"test-output");
    [STAThread] static void Main(string[] args){
        bool test=args.Contains("--verify");
        using var mutex=new Mutex(true,test?"Local\\MatAnalysis.Verification":"Local\\MatAnalysis.Launch",out bool first);
        using var signal=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\MatAnalysis.Show");
        if(!first){if(!test&&!args.Contains("--load-course"))signal.Set();Environment.ExitCode=2;return;}
        var profile=args.FirstOrDefault(x=>x.StartsWith("--profile="));
        var guid=profile==null?Guid.NewGuid():Guid.Parse(profile.Substring(10));
        Environment.ExitCode=new Program(test,args.Contains("--tray"),test?null:signal,args.Contains("--load-course")&&!test,guid).Run();
    }
    Program(bool test,bool background,EventWaitHandle? wake,bool loadCourse,Guid profile){
        this.test=test;this.background=background;this.wake=wake;this.loadCourse=loadCourse;
        folder=test?Path.Combine(testRoot,profile.ToString("N")):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"MatAnalysis");
        pack=new[]{AppContext.BaseDirectory,Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,".."))}
            .Select(d=>Path.Combine(d,"matanalysis-lessons.json")).FirstOrDefault(File.Exists);
        ShutdownMode=ShutdownMode.OnExplicitShutdown;
        DispatcherUnhandledException+=(_,e)=>{e.Handled=true;Fail(e.Exception);};
    }
    void Fail(Exception ex){
        if(test||loadCourse){Directory.CreateDirectory(testRoot);File.WriteAllText(Path.Combine(testRoot,"error.txt"),ex.ToString());Shutdown(1);}
        else MessageBox.Show(ex.Message,Title,MessageBoxButton.OK,MessageBoxImage.Warning);
    }
    protected override async void OnStartup(StartupEventArgs args){
        try {
            Directory.CreateDirectory(folder);
            db=new Storage(Path.Combine(folder,"study.sqlite"));
            main.Width=Math.Min(main.Width,SystemParameters.WorkArea.Width-24);
            main.Height=Math.Min(main.Height,SystemParameters.WorkArea.Height-20);
            main.Content=web;
            main.Closing+=(_,a)=>{if(!closing){a.Cancel=true;HideMain();}};
            if(!test&&!loadCourse){
                var menu=new Forms.ContextMenuStrip();
                menu.Items.Add("Открыть",null,(_,_)=>ShowMain());
                foreach(var (id,name) in new[]{("lesson","Мини-урок"),("strict","Формулировки"),("formula","Формулы"),("exercise","Задача")})
                    menu.Items.Add(name,null,(_,_)=>{ShowMain();Send(new {type="start",block=id});});
                menu.Items.Add("Пауза / Продолжить",null,(_,_)=>Send(new {type="pause"}));
                menu.Items.Add("Выход",null,(_,_)=>ExitApp());
                tray=new Forms.NotifyIcon{Icon=System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath!),Text=Title,Visible=true,ContextMenuStrip=menu};
                tray.DoubleClick+=(_,_)=>ShowMain();
                SystemEvents.SessionSwitch+=Session;
                SystemEvents.PowerModeChanged+=Power;
            }
            if(test||loadCourse){main.ShowActivated=false;main.ShowInTaskbar=false;main.Left=-10000;main.Top=-10000;main.WindowStartupLocation=WindowStartupLocation.Manual;}
            if(background&&!test){
                main.ShowActivated=false;main.ShowInTaskbar=false;
                main.WindowStartupLocation=WindowStartupLocation.Manual;
                main.Left=-10000;main.Top=-10000;
            }
            main.Show();
            env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(folder,"View"));
            await web.EnsureCoreWebView2Async(env);
            Prepare(web.CoreWebView2,false);
            web.CoreWebView2.WebMessageReceived+=Message;
            web.Source=new Uri(Origin+"index.html");
            timer.Tick+=(_,_)=>{
                if(wake?.WaitOne(0)==true)ShowMain();
                if(!loaded||test||closing||loadCourse)return;
                bool ok=!locked&&Desktop.Available();
                if(!ok&&bubble?.IsVisible==true&&!preview)CloseNotice("close");
                Send(new {type="tick",ok,resume});
                resume=false;
            };
            timer.Start();
            dismiss.Tick+=(_,_)=>CloseNotice("close");
            if(test||loadCourse){await Task.Delay(55000);if(!closing)Fail(new Exception("Истекло время проверки интерфейса."));}
        }catch(Exception e){Fail(e);Shutdown(1);}
    }
    void Power(object sender,PowerModeChangedEventArgs e){if(e.Mode==PowerModes.Resume)resume=true;}
    void Session(object sender,SessionSwitchEventArgs e){
        if(e.Reason==SessionSwitchReason.SessionLock)locked=true;
        if(e.Reason==SessionSwitchReason.SessionUnlock){locked=false;resume=true;}
    }
    void Prepare(CoreWebView2 core,bool isPopup){
        var ui=Path.Combine(AppContext.BaseDirectory,"ui");
        if(test){
            var temp=Path.Combine(folder,"test-ui");
            if(!isPopup){
                foreach(var file in Directory.EnumerateFiles(ui,"*",SearchOption.AllDirectories)){
                    var target=Path.Combine(temp,Path.GetRelativePath(ui,file));
                    Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                    File.Copy(file,target,true);
                }
                File.Copy(Path.Combine(Environment.CurrentDirectory,"tests","windows.mjs"),Path.Combine(temp,"verify.mjs"),true);
            }
            ui=temp;
        }
        core.SetVirtualHostNameToFolderMapping("study.local",ui,CoreWebView2HostResourceAccessKind.Deny);
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.IsZoomControlEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.NavigationStarting+=(_,a)=>a.Cancel=a.Uri!=Origin+(isPopup?"notice.html":"index.html");
        core.NewWindowRequested+=(_,a)=>a.Handled=true;
        core.PermissionRequested+=(_,a)=>a.State=CoreWebView2PermissionState.Deny;
        core.ProcessFailed+=(_,a)=>{if(a.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)core.Reload();};
    }
    void ShowMain(){
        main.Show();if(main.WindowState==WindowState.Minimized)main.WindowState=WindowState.Normal;
        main.Activate();web.Focus();
    }
    void HideMain(){Send(new {type="hide"});main.Hide();}
    void Send(object message)=>web.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(message));
    void ExitApp(){
        if(!loaded){closing=true;Shutdown();return;}
        Send(new {type="flush"});
    }
    protected override void OnSessionEnding(SessionEndingCancelEventArgs e){closing=true;base.OnSessionEnding(e);}
    protected override void OnExit(ExitEventArgs e){
        closing=true;timer.Stop();dismiss.Stop();
        if(tray!=null){tray.Visible=false;tray.Dispose();}
        if(!test){SystemEvents.SessionSwitch-=Session;SystemEvents.PowerModeChanged-=Power;}
        popup?.Dispose();web.Dispose();db?.Dispose();
        base.OnExit(e);
    }
    void CloseNotice(string action){
        dismiss.Stop();
        bubble?.Hide();
        popup?.CoreWebView2?.PostWebMessageAsString("stop");
        if(noticeBlock.Length>0&&!preview){
            if(action=="start")ShowMain();
            Send(new {type="noticeClosed",epoch,action,block=noticeBlock});
        }
        noticeBlock="";
    }
    async Task ShowNotice(JsonElement msg){
        var requested=msg.GetProperty("epoch").GetString();
        if(openingPopup||requested!=epoch)return;
        openingPopup=true;
        try{
            if(bubble==null){
                popup=new WebView2CompositionControl{DefaultBackgroundColor=System.Drawing.Color.Transparent};
                bubble=new Window{Content=popup,WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,ShowInTaskbar=false,
                    ShowActivated=false,Topmost=true,AllowsTransparency=true,Background=Brushes.Transparent,Width=440,Height=180};
                bubble.Left=-10000;bubble.Top=-10000;bubble.Show();
                await popup.EnsureCoreWebView2Async(env).WaitAsync(TimeSpan.FromSeconds(10));
                Prepare(popup.CoreWebView2,true);
                var task=new TaskCompletionSource();
                popup.CoreWebView2.WebMessageReceived+=(_,e)=>{
                    var a=e.TryGetWebMessageAsString();
                    if(a=="ready")task.TrySetResult();
                    else if(a.StartsWith(epoch+"|",StringComparison.Ordinal))CloseNotice(a.Substring(epoch.Length+1));
                };
                popup.Source=new Uri(Origin+"notice.html");
                await task.Task.WaitAsync(TimeSpan.FromSeconds(10));
                bubble.Hide();
            }
            if(requested!=epoch)return;
            if(bubble.IsVisible)CloseNotice("close");
            var s=msg.GetProperty("style");
            int N(string k)=>s.GetProperty(k).GetInt32();
            preview=msg.GetProperty("preview").GetBoolean();
            noticeBlock=msg.GetProperty("block").GetString()!;
            if(!preview&&!test&&(!Desktop.Available()||locked)){CloseNotice("cancel");return;}
            int width=352+(s.GetProperty("avatar").GetString()=="none"?0:N("size"))+Math.Max(0,N("scale")-100)*2;
            int height=Math.Max(168+Math.Max(0,N("scale")-100),N("size")+36);
            void Place()=>Desktop.Position(bubble,s.GetProperty("monitor").GetString()!,s.GetProperty("corner").GetString()!,N("offset"),width,height);
            bubble.Width=width;bubble.Height=height;
            if(!test)Place();
            bubble.Show();
            if(!test)Place();
            popup!.CoreWebView2.PostWebMessageAsJson(msg.GetRawText());
            if(!preview)Send(new {type="shown",epoch,block=noticeBlock});
            if(test)Send(new {type="previewReady"});
            dismiss.Interval=TimeSpan.FromSeconds(msg.GetProperty("seconds").GetInt32());dismiss.Start();
        }catch{
            popup?.Dispose();bubble?.Close();popup=null;bubble=null;
            throw;
        }finally{openingPopup=false;}
    }
    const string RunKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
    static bool AutoStart()=>Registry.CurrentUser.OpenSubKey(RunKey)?.GetValue("MatAnalysis")!=null;
    async void Message(object? sender,CoreWebView2WebMessageReceivedEventArgs args){
        if(args.Source!=Origin+"index.html")return;
        try{
            var m=JsonSerializer.Deserialize<JsonElement>(args.WebMessageAsJson);
            string S(string k)=>m.GetProperty(k).GetString()!;
            switch(S("type")){
                case "ready":
                    if(background&&!test&&!loaded){
                        main.Hide();main.ShowInTaskbar=true;main.ShowActivated=true;
                        main.Left=SystemParameters.WorkArea.Left+(SystemParameters.WorkArea.Width-main.Width)/2;
                        main.Top=SystemParameters.WorkArea.Top+(SystemParameters.WorkArea.Height-main.Height)/2;
                    }
                    loaded=true;
                    var glossary=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"..","definitions.json"));
                    JsonElement? terms=null;
                    if(File.Exists(glossary))try{terms=JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(glossary));}catch(JsonException){}
                    Send(new {type="init",data=db.Load(),test,loadCourse,auto=AutoStart(),bundled=pack!=null,terms,
                        screens=Forms.Screen.AllScreens.Select(s=>s.DeviceName),schema=JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,"ui","schema.json")))});
                    break;
                case "save":db.Save(m.GetProperty("data"));break;
                case "commit":
                    try{
                        if(m.GetProperty("data").EnumerateObject().Any(x=>x.Name.StartsWith("pack."))&&db.Load().ContainsKey("active"))
                            db.Backup(Path.Combine(folder,"before-course-"+DateTime.Now.ToString("yyyyMMdd-HHmmssfff")+".sqlite"));
                        db.Save(m.GetProperty("data"));
                    }catch(Exception e){Send(new {type="commitFailed",text=e.Message});break;}
                    Send(new {type="committed",visible=bubble?.IsVisible==true});break;
                case "loadedCourse" when loadCourse:
                    if(db.Load()["active"].GetString()!=S("id"))throw new Exception("Не сохранён выбранный предмет");
                    Directory.CreateDirectory(testRoot);
                    File.WriteAllText(Path.Combine(testRoot,"course-result.json"),m.GetRawText());
                    closing=true;Shutdown();break;
                case "quit":closing=true;Shutdown();break;
                case "tray":HideMain();break;
                case "exit":ExitApp();break;
                case "notice":await ShowNotice(m);break;
                case "cancel":CloseNotice("cancel");epoch=S("epoch");break;
                case "auto" when !test:
                    using(var key=Registry.CurrentUser.CreateSubKey(RunKey)){
                        if(m.GetProperty("on").GetBoolean())key.SetValue("MatAnalysis","\""+Environment.ProcessPath+"\" --tray");
                        else key.DeleteValue("MatAnalysis",false);
                    }
                    Send(new {type="auto",on=AutoStart()});break;
                case "import":{
                    string? path=pack;
                    if(!m.GetProperty("bundled").GetBoolean()){
                        var dlg=new OpenFileDialog{Filter="Учебный пакет (*.json)|*.json"};
                        if(dlg.ShowDialog(main)!=true)return;
                        path=dlg.FileName;
                    }
                    if(path==null||new FileInfo(path).Length>16*1024*1024)throw new Exception("Файл не найден или превышает 16 МБ.");
                    Send(new {type="pack",initial=m.TryGetProperty("initial",out var first)&&first.GetBoolean(),text=File.ReadAllText(path,new UTF8Encoding(false,true))});
                    break;
                }
                case "backup":{
                    var d=new SaveFileDialog{Filter="Резервная копия (*.sqlite)|*.sqlite",FileName="МатАнализ-"+DateTime.Now.ToString("yyyy-MM-dd")+".sqlite"};
                    if(d.ShowDialog(main)!=true)return;
                    db.Backup(d.FileName);
                    Send(new {type="info",text="Копия сохранена"});break;
                }
                case "restore":{
                    var d=new OpenFileDialog{Filter="Резервная копия (*.sqlite)|*.sqlite"};
                    if(d.ShowDialog(main)!=true)return;
                    if(MessageBox.Show(main,"Заменить текущие данные копией? Текущее состояние сохранится в папке приложения.",Title,MessageBoxButton.YesNo)!=MessageBoxResult.Yes)return;
                    Send(new {type="restore",data=db.ReadBackup(d.FileName)});break;
                }
                case "replace":
                    db.Backup(Path.Combine(folder,"до-восстановления-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".sqlite"));
                    db.Save(m.GetProperty("data"),true);web.Reload();break;
                case "capture" when test:{
                    var name=new string(S("name").Where(char.IsAsciiLetterOrDigit).ToArray());
                    await using var stream=File.Create(Path.Combine(testRoot,name+".png"));
                    var target=name=="notice"?popup!.CoreWebView2:web.CoreWebView2;
                    await target.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
                    Send(new {type="captured"});break;
                }
                case "done" when test:
                    var copy=Path.Combine(folder,"backup.sqlite");
                    db.Backup(copy);
                    var records=db.ReadBackup(copy);
                    if(!records.ContainsKey("progress."+records["active"].GetString()))throw new Exception("Backup failed");
                    db.Save(JsonSerializer.SerializeToElement(records),true);
                    if(db.Load().Count!=records.Count)throw new Exception("Restore failed");
                    File.AppendAllText(Path.Combine(testRoot,"windows-result.txt"),S("report")+". Проверены SQLite, резервная копия и восстановление.\n");closing=true;Shutdown();break;
                case "error" when test||loadCourse:Fail(new Exception(S("text")));break;
            }
        }catch(Exception e){
            if(test||loadCourse)Fail(e);
            else Send(new {type="error",text=e.Message});
        }
    }
}
