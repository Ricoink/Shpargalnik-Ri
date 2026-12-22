using System;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using Forms=System.Windows.Forms;

static class Desktop {
    [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint Size,Time; }
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left,Top,Right,Bottom; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput input);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int index,int val);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr h,int mode,out uint x,out uint y);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(System.Drawing.Point p,int flags);
    public static bool Available(){
        var x=new LastInput{Size=8};
        if(!GetLastInputInfo(ref x)||unchecked((uint)Environment.TickCount-x.Time)>=300000)return false;
        if(SHQueryUserNotificationState(out int state)!=0||state!=5)return false;
        var h=GetForegroundWindow();
        if(h==IntPtr.Zero)return false;
        if(h==GetDesktopWindow()||h==GetShellWindow())return true;
        if(!GetWindowRect(h,out var r))return false;
        var b=Forms.Screen.FromHandle(h).Bounds;
        return !(r.Left<=b.Left&&r.Top<=b.Top&&r.Right>=b.Right&&r.Bottom>=b.Bottom);
    }
    public static void Position(Window w,string monitor,string corner,int offset,int width,int height){
        var screen=Array.Find(Forms.Screen.AllScreens,s=>s.DeviceName==monitor)??Forms.Screen.FromHandle(GetForegroundWindow());
        var area=screen.WorkingArea;
        var point=new System.Drawing.Point(area.Left+5,area.Top+5);
        var scale=GetDpiForMonitor(MonitorFromPoint(point,2),0,out uint dpi,out _)==0?dpi/96.0:1;
        var handle=new WindowInteropHelper(w).Handle;
        SetWindowLong(handle,-20,GetWindowLong(handle,-20)|0x08000000|0x80);
        int px=Math.Min(area.Width,(int)Math.Ceiling(width*scale)),py=Math.Min(area.Height,(int)Math.Ceiling(height*scale));
        int dx=Math.Clamp((int)(offset*scale),0,area.Width-px),dy=Math.Clamp((int)(offset*scale),0,area.Height-py);
        SetWindowPos(handle,new IntPtr(-1),corner.EndsWith("r")?area.Right-px-dx:area.Left+dx,
            corner.StartsWith("b")?area.Bottom-py-dy:area.Top+dy,px,py,0x10);
    }
}
