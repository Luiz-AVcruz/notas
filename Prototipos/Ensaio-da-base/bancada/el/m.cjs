const { app, BrowserWindow } = require("electron");
app.setPath("userData", process.env.DADOS_EL);
app.whenReady().then(() => {
  const w = new BrowserWindow({
    show: false,
    width: 1280,
    height: 860,
    useContentSize: true,
    webPreferences: { backgroundThrottling: false, offscreen: true },
  });
  w.webContents.session.setPermissionRequestHandler((a, b, c) => c(true));
  w.webContents.on("will-prevent-unload", (e) => e.preventDefault());
  w.loadURL("about:blank");
});
app.on("window-all-closed", () => app.quit());
