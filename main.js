const { app, BrowserWindow, ipcMain, globalShortcut } = require("electron");
const path = require("path");
const { SerialPort } = require("serialport");
const { ReadlineParser } = require("@serialport/parser-readline");
const { processData } = require("./utils_new");
const { testData1, testData, testData2, testData3 } = require("./test");

let mainWindow;
let serialPort;
let parser;
let serialPortData = "";

function createWindow() {
  mainWindow = new BrowserWindow({
    // width: 800,
    // height: 600,
    fullscreen: true,
    kiosk: true,
    frame: false,
    // alwaysOnTop: true,
    alwaysOnTop: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  // mainWindow.loadFile(path.join(__dirname, "views", "index.html"));
  // mainWindow.loadFile(path.join(__dirname, "views", "index-2.html"));
  mainWindow.loadFile(path.join(__dirname, "views", "index3.html"));

  // mainWindow.webContents.openDevTools();

  initializeSerialPort();
  registerQuitShortcut();

  // simulateDataTransmission1(testData2);
  // simulateDataTransmission1(testData1);
  // simulateDataTransmission1(testData3);

  // setTimeout(function () {
  //   simulateDataTransmission(testData1);
  // }, 5000);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  globalShortcut.register("CommandOrControl+Q", () => {
    app.quit();
  });
}

function registerQuitShortcut() {
  const ret = globalShortcut.register("CommandOrControl+Q", () => {
    app.quit();
  });

  if (!ret) {
    console.error("Failed to register quit shortcut");
  }

  console.log(
    "Shortcut registered:",
    globalShortcut.isRegistered("CommandOrControl+Q")
  );
}

function initializeSerialPort() {
  const portName = "/dev/serial0";
  // const portName = "/dev/pts/2";
  // const portName = "/dev/pts/3";

  try {
    serialPort = new SerialPort({
      path: portName,
      baudRate: 9600,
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

    parser = serialPort.pipe(new ReadlineParser({ delimiter: "\n" }));

    parser.on("data", (data) => {
      if (data.slice(1, 3) == "13") {
        mainWindow.webContents.send("clear-screen", "clear");
        serialPortData = "";
      } else {
        serialPortData += data;
        if (serialPortData) {
          mainWindow.webContents.send(
            "serial-data",
            processData(serialPortData)
          );
        }
      }
    });

    // parser.on("data", (data) => {
    //   // serialPortData += data;
    //   if (mainWindow) {
    //     mainWindow.webContents.send("serial-data", processData(data));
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

app.whenReady().then(createWindow);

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

// IPC communication for port management
ipcMain.handle("get-ports", async () => {
  return await SerialPort.list();
});

ipcMain.on("change-port", (event, portInfo) => {
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }
  initializeSerialPort(portInfo.path, portInfo.baudRate);
});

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
