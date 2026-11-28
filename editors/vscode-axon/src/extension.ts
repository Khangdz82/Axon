import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import * as vscode from "vscode";
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
} from "vscode-languageclient/node";

let client: LanguageClient | undefined;

function resolveAxcBinary(): string {
  const config = vscode.workspace.getConfiguration("axon");
  const inspected = config.inspect<string>("compilerPath");
  // Security (CWE-426): never honor workspace-level compilerPath or workspace bin/axc in untrusted workspaces
  const cfg = vscode.workspace.isTrusted
    ? (config.get<string>("compilerPath") || "axc")
    : (inspected?.globalValue || "axc");
  if (cfg !== "axc") return cfg;

  const folders = vscode.workspace.workspaceFolders;
  const binName = process.platform === "win32" ? "axc.exe" : "axc";
  if (vscode.workspace.isTrusted && folders && folders.length > 0) {
    const localWin = path.join(folders[0].uri.fsPath, "bin", binName);
    if (fs.existsSync(localWin)) return localWin;
    const localLinux = path.join(folders[0].uri.fsPath, "bin", "axc-linux-x64");
    if (process.platform === "linux" && fs.existsSync(localLinux)) return localLinux;
    const localMac = path.join(folders[0].uri.fsPath, "bin", "axc-macos-arm64");
    if (process.platform === "darwin" && fs.existsSync(localMac)) return localMac;
  }

  const homeBin = path.join(os.homedir(), ".axon", "bin", binName);
  if (fs.existsSync(homeBin)) return homeBin;
  return binName;
}

function runInTerminal(name: string, args: string[]) {
  if (!vscode.workspace.isTrusted) {
    vscode.window.showWarningMessage("Axon: Trust this workspace before running compiler commands.");
    return;
  }
  const axc = resolveAxcBinary();
  // Security (CWE-78): ProcessExecution passes argv[] directly with zero shell interpolation
  const task = new vscode.Task(
    { type: "axon", task: name },
    vscode.TaskScope.Workspace,
    name,
    "axon",
    new vscode.ProcessExecution(axc, args)
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Shared };
  void vscode.tasks.executeTask(task);
}

async function startLsp(context: vscode.ExtensionContext) {
  const enabled = vscode.workspace.getConfiguration("axon").get<boolean>("enableLsp", true);
  if (!enabled || !vscode.workspace.isTrusted) return;

  const axc = resolveAxcBinary();
  const serverOptions: ServerOptions = {
    command: axc,
    args: ["lsp"],
  };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "axon" }],
    synchronize: {
      fileEvents: vscode.workspace.createFileSystemWatcher("**/*.ax"),
    },
  };

  client = new LanguageClient("axonLsp", "Axon Semantic Language Server", serverOptions, clientOptions);
  await client.start();
  context.subscriptions.push(client);
}

export async function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand("axon.runFile", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;
      ed.document.save();
      runInTerminal("Axon Run", ["run", ed.document.fileName]);
    }),
    vscode.commands.registerCommand("axon.testFile", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;
      ed.document.save();
      runInTerminal("Axon Test", ["test", ed.document.fileName]);
    }),
    vscode.commands.registerCommand("axon.checkFile", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;
      ed.document.save();
      runInTerminal("Axon Check", ["check", ed.document.fileName]);
    }),
    vscode.commands.registerCommand("axon.auditWorkspace", () => {
      runInTerminal("Axon Audit", ["audit"]);
    }),
    vscode.commands.registerCommand("axon.restartLsp", async () => {
      if (client) {
        await client.stop();
        client = undefined;
      }
      await startLsp(context);
      vscode.window.showInformationMessage("Axon Language Server restarted.");
    })
  );

  await startLsp(context);
}

export function deactivate(): Thenable<void> | undefined {
  return client ? client.stop() : undefined;
}
