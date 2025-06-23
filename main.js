const {
  app,
  BrowserWindow,
  globalShortcut,
  dialog,
  ipcMain,
} = require("electron");
const path = require("path");
const { SerialPort } = require("serialport");
const { ReadlineParser } = require("@serialport/parser-readline");
const { processData } = require("./utils_new");
require("./controllers/electron");
const Settings = require("./models/settings");
const { testData1, testData, testData2, testData3 } = require("./test");

let mainWindow;
let serialPort;
let parser;
let serialPortData = "";
let currentPage = "index";
let settingsData = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    // width: 800,
    // height: 600,
    fullscreen: settingsData.fullscreen,
    kiosk: settingsData.kiosk,
    frame: settingsData.frame,
    alwaysOnTop: settingsData.alwaysOnTop,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  mainWindow.loadFile(path.join(__dirname, "views", "index3.html"));

  if (settingsData.openDevTools) mainWindow.webContents.openDevTools();

  initializeSerialPort();
  registerQuitShortcut();

  // simulateDataTransmission1(testData3);

  // mainWindow.on("closed", () => {
  //   mainWindow = null;
  // });

  mainWindow.on("closed", () => {
    mainWindow = null;
    if (serialPort && serialPort.isOpen) {
      serialPort.close((err) => {
        if (err) console.error("Error closing port:", err.message);
        serialPort = null;
      });
    }
  });
  globalShortcut.register("CommandOrControl+Q", () => {
    app.quit();
  });
}

function registerQuitShortcut() {
  globalShortcut.unregisterAll();

  const ret = globalShortcut.register("CommandOrControl+Q", () => {
    app.quit();
  });

  globalShortcut.register("CommandOrControl+A", () => {
    if (currentPage === "index") {
      openAdminSettings();
    }
  });

  globalShortcut.register("CommandOrControl+SHIFT+C", () => {
    if (currentPage === "index") {
      mainWindow.webContents.send("clear-screen", "clear");
      serialPortData = "";
    }
  });

  globalShortcut.register("CommandOrControl+Shift+D", () => {
    openDeveloperSettings();
  });

  if (!ret) {
    console.error("Failed to register quit shortcut");
  }
}

// function initializeSerialPort() {
//   if (serialPort) {
//     serialPort.close((err) => {
//       if (err) console.error("Error closing previous port:", err.message);
//       createNewSerialPort();
//     });
//   } else {
//     createNewSerialPort();
//   }
// }

// function createNewSerialPort() {
//   const portName = settingsData ? `${settingsData.port}` : "/dev/serial0";
//   const baudRate = settingsData ? Number(settingsData.baudRate) : 9600;

//   try {
//     serialPort = new SerialPort({
//       path: portName,
//       baudRate: baudRate,
//       autoOpen: false,
//     });

//     const openPort = (retries = 3) => {
//       serialPort.open((err) => {
//         if (err) {
//           if (retries > 0) {
//             console.log(`Retrying... ${retries} attempts left`);
//             setTimeout(() => openPort(retries - 1), 1000);
//           } else {
//             console.error("Final error opening port:", err.message);
//             mainWindow.webContents.send("serial-error", err.message);
//           }
//           return;
//         }
//         console.log(`Serial Port ${portName} is Open`);
//       });
//     };

//     openPort();
//   } catch (err) {
//     console.error("Serial port initialization error:", err.message);
//   }
// }

function initializeSerialPort() {
  const portName = settingsData ? `${settingsData.port}` : "/dev/serial0";
  const baudRate = settingsData ? Number(settingsData.baudRate) : 9600;
  // const portName = "/dev/pts/2";
  // const portName = "/dev/pts/3";

  try {
    serialPort = new SerialPort({
      path: portName,
      baudRate: baudRate,
      autoOpen: false,
    });

    serialPort.open((err) => {
      if (err) {
        console.error("Error opening port:", err.message);
        mainWindow.webContents.send("serial-error", err.message);
        return;
      }
      console.log(`Serial Port ${portName} is Open`);
    });

    serialPort.on("data", (raw) => {
      console.log("Raw HEX:", raw.toString("hex"));
      console.log("Raw ASCII:", raw.toString());
      const data = raw.toString();
      if (data.slice(1, 3) == "13") {
        mainWindow.webContents.send("clear-screen", "clear");
        serialPortData = "";
        return;
      }

      if (data.includes("$13")) {
        const index = data.indexOf("$13");
        const processedData = data.slice(index);
        serialPortData = processedData;
      } else {
        serialPortData += data;
      }

      if (serialPortData) {
        mainWindow.webContents.send("serial-data", processData(serialPortData));
      }
    });

    // parser = serialPort.pipe(new ReadlineParser({ delimiter: "\n" }));

    // parser.on("data", (data) => {
    //   console.log("data: ", data);
    //   if (data.slice(1, 3) == "13") {
    //     mainWindow.webContents.send("clear-screen", "clear");
    //     serialPortData = "";
    //   } else {
    //     serialPortData += data;
    //     if (serialPortData) {
    //       mainWindow.webContents.send(
    //         "serial-data",
    //         processData(serialPortData)
    //       );
    //     }
    //   }
    // });

    serialPort.on("error", (err) => {
      console.error("Serial port error:", err.message);
      if (mainWindow) {
        mainWindow.webContents.send("serial-error", err.message);
      }
    });
  } catch (err) {
    console.error("Serial port initialization error:", err.message);
  }
}

async function updateSettings() {
  const data = await Settings.fetchData();
  settingsData = data;
  return data;
}

async function openAdminSettings() {
  const result = await dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "Admin Settings",
    message: "Open Admin Settings",
    buttons: ["Yes", "No"],
  });

  if (result.response === 0 && mainWindow) {
    currentPage = "settings";
    mainWindow
      .loadFile(path.join(__dirname, "views", "settings.html"))
      .then(() => {
        mainWindow.webContents.send("settings-data", settingsData);
      });
  }
}

// async function openAdminSettings() {
//   const focusedWindow = BrowserWindow.getFocusedWindow();
//   if (!focusedWindow) return;

//   const result = await dialog.showMessageBox(focusedWindow, {
//     type: "info",
//     title: "Admin Settings",
//     message: "Open Admin Settings",
//     buttons: ["Yes", "No"],
//   });

//   if (result.response === 0) {
//     currentPage = "settings";
//     focusedWindow
//       .loadFile(path.join(__dirname, "views", "settings.html"))
//       .then(() => {
//         focusedWindow.webContents.send("settings-data", settingsData);
//       });
//   }
// }

async function openDeveloperSettings() {
  const result = await dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "Developer Settings",
    message: "Open Developer Settings",
    buttons: ["Yes", "No"],
  });

  if (result.response === 0 && mainWindow) {
    currentPage = "developer";
    mainWindow
      .loadFile(path.join(__dirname, "views", "developer.html"))
      .then(() => {
        mainWindow.webContents.send("settings-data", settingsData);
      });
  }
}

ipcMain.on("change-screen", async (event, data) => {
  if (data === "index") {
    await updateSettings();
    currentPage = "index";

    if (mainWindow) {
      mainWindow.removeAllListeners("closed");

      mainWindow.on("closed", () => {
        mainWindow = null;
        serialPort.close();
        createWindow();
      });
      mainWindow.close();
    } else {
      createWindow();
    }
  }
});

// ipcMain.on("change-screen", async (event, data) => {
//   if (data === "index") {
//     await updateSettings();
//     currentPage = "index";

//     if (mainWindow) {
//       mainWindow.removeAllListeners("closed");

//       mainWindow.on("closed", () => {
//         mainWindow = null;
//         serialPort = null;
//         createWindow();
//       });

//       mainWindow.close();
//     } else {
//       createWindow();
//     }
//   }
// });

function simulateDataTransmission(data) {
  mainWindow.webContents.send("serial-data", data);
}

function simulateDataTransmission1(data) {
  data.forEach((each, i) => {
    setTimeout(function () {
      if (each.slice(1, 3) == "13") {
        mainWindow.webContents.send("clear-screen", "clear");
        serialPortData = "";
      } else {
        serialPortData += each;
        if (serialPortData) {
          mainWindow.webContents.send(
            "serial-data",
            processData(serialPortData)
          );
        }
      }
    }, i * 1000);
  });
}

async function initializeApp() {
  await updateSettings();
  createWindow();
}
app.commandLine.appendSwitch("disable-gpu");
app.commandLine.appendSwitch("disable-software-rasterizer");
app.commandLine.appendSwitch("disable-gpu-compositing");
app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("disable-accelerated-2d-canvas");
app.commandLine.appendSwitch("disable-accelerated-video-decode");
app.disableHardwareAcceleration();
app.whenReady().then(initializeApp);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
