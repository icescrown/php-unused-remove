// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import { PHPParser, UseStatement } from './phpParser';

// 诊断集合，用于存储和管理诊断信息
let diagnosticCollection: vscode.DiagnosticCollection;

/**
 * 获取当前配置
 */
function getConfiguration() {
	return vscode.workspace.getConfiguration('php-unused-remove');
}

/**
 * 检查是否启用了自动检测
 */
function isAutoDetectEnabled() {
	return getConfiguration().get<boolean>('enableAutoDetect', true);
}

/**
 * 检查是否启用了诊断
 */
function isDiagnosticsEnabled() {
	return getConfiguration().get<boolean>('showDiagnostics', true);
}

/**
 * 检查是否启用了通知
 */
function isNotificationsEnabled() {
	return getConfiguration().get<boolean>('showNotifications', true);
}

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

	// Use the console to output diagnostic information (console.log) and errors (console.error)
	// This line of code will only be executed once when your extension is activated
	console.log('Congratulations, your extension "php-unused-remove" is now active!');

	// 创建诊断集合
	diagnosticCollection = vscode.languages.createDiagnosticCollection('php-unused-remove');
	
	// 监听配置变化
	const configChangeSubscription = vscode.workspace.onDidChangeConfiguration(e => {
		if (e.affectsConfiguration('php-unused-remove')) {
			// 更新当前已打开的PHP文件的诊断
			vscode.workspace.textDocuments.forEach(doc => {
				if (doc.languageId === 'php') {
					updateDiagnostics(doc);
				}
			});
		}
	});

	// 注册删除未使用引用的命令
	const disposable = vscode.commands.registerCommand('php-unused-remove.removeUnusedImports', () => {
		// 获取当前活动编辑器
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			vscode.window.showErrorMessage('No active editor found!');
			return;
		}

		// 只处理PHP文件
		if (editor.document.languageId !== 'php') {
			vscode.window.showErrorMessage('This command only works with PHP files!');
			return;
		}

		// 执行删除未使用引用的操作
		removeUnusedImports(editor);
	});

	// 注册Code Action提供者
	const codeActionProvider = vscode.languages.registerCodeActionsProvider('php', {
		provideCodeActions(document: vscode.TextDocument, range: vscode.Range | vscode.Selection, context: vscode.CodeActionContext) {
			// 检查是否有我们的诊断
			const ourDiagnostics = context.diagnostics.filter(diag => diag.source === 'php-unused-remove');
			if (ourDiagnostics.length === 0) {
				return [];
			}

			// 创建多个类型的Code Action，确保快速修复能被找到
			const actions: vscode.CodeAction[] = [];

			// 1. 快速修复（单个问题）
			const quickFixAction = new vscode.CodeAction('Remove unused imports', vscode.CodeActionKind.QuickFix);
			quickFixAction.command = {
				command: 'php-unused-remove.removeUnusedImports',
				title: 'Remove unused imports'
			};
			quickFixAction.diagnostics = ourDiagnostics;
			actions.push(quickFixAction);

			// 2. 修复所有（全局问题）
			const fixAllAction = new vscode.CodeAction('Remove all unused imports', vscode.CodeActionKind.SourceFixAll);
			fixAllAction.command = {
				command: 'php-unused-remove.removeUnusedImports',
				title: 'Remove all unused imports'
			};
			fixAllAction.diagnostics = ourDiagnostics;
			actions.push(fixAllAction);

			// 3. 源操作（Source Action）
			const sourceAction = new vscode.CodeAction('Remove unused imports', vscode.CodeActionKind.SourceOrganizeImports);
			sourceAction.command = {
				command: 'php-unused-remove.removeUnusedImports',
				title: 'Remove unused imports'
			};
			sourceAction.diagnostics = ourDiagnostics;
			actions.push(sourceAction);

			return actions;
		}
	}, { 
		providedCodeActionKinds: [
			vscode.CodeActionKind.QuickFix,
			vscode.CodeActionKind.SourceFixAll,
			vscode.CodeActionKind.SourceOrganizeImports
		] 
	});

	// 监听文件打开和保存事件，更新诊断
	const didOpenSubscription = vscode.workspace.onDidOpenTextDocument(updateDiagnostics);
	const didSaveSubscription = vscode.workspace.onDidSaveTextDocument(updateDiagnostics);
	const didChangeSubscription = vscode.workspace.onDidChangeTextDocument(e => updateDiagnostics(e.document));

	// 更新当前已打开的PHP文件的诊断
	vscode.workspace.textDocuments.forEach(doc => {
		if (doc.languageId === 'php') {
			updateDiagnostics(doc);
		}
	});

	// 订阅所有可释放资源
	context.subscriptions.push(
		disposable,
		diagnosticCollection,
		codeActionProvider,
		didOpenSubscription,
		didSaveSubscription,
		didChangeSubscription,
		configChangeSubscription
	);
}

/**
 * 删除未使用的引用
 */
function removeUnusedImports(editor: vscode.TextEditor): void {
	// 获取未使用的use语句
	const unusedUseStatements = PHPParser.getUnusedUseStatements(editor.document);
	
	if (unusedUseStatements.length === 0) {
		// 检查是否启用了通知
		if (isNotificationsEnabled()) {
			vscode.window.showInformationMessage('No unused imports found!');
		}
		return;
	}

	// 按行号倒序排列，确保删除时不会影响后续行的位置
	const sortedUseStatements = unusedUseStatements.sort((a, b) => b.line - a.line);

	// 执行编辑操作
	editor.edit(editBuilder => {
		// 记录已处理的use语句范围，避免重复删除
		const processedRanges = new Set<string>();

		sortedUseStatements.forEach(useStmt => {
			const rangeKey = `${useStmt.start}-${useStmt.end}`;
			if (processedRanges.has(rangeKey)) {
				return;
			}

			// 获取完整的行范围，包括换行符
			const lineStart = editor.document.positionAt(useStmt.start);
			const line = editor.document.lineAt(lineStart.line);
			// 使用rangeIncludingLineBreak确保删除整行（包括换行符）
			editBuilder.delete(line.rangeIncludingLineBreak);
			processedRanges.add(rangeKey);
		});
	}).then(success => {
		if (success) {
			// 检查是否启用了通知
			if (isNotificationsEnabled()) {
				vscode.window.showInformationMessage(`Removed ${unusedUseStatements.length} unused import(s)!`);
			}
			// 更新诊断信息
			updateDiagnostics(editor.document);
		} else {
			// 检查是否启用了通知
			if (isNotificationsEnabled()) {
				vscode.window.showErrorMessage('Failed to remove unused imports!');
			}
		}
	});
}

/**
 * 更新诊断信息
 */
function updateDiagnostics(document: vscode.TextDocument): void {
	// 只处理PHP文件
	if (document.languageId !== 'php') {
		return;
	}

	// 检查是否启用了自动检测
	if (!isAutoDetectEnabled()) {
		// 清除诊断信息
		diagnosticCollection.set(document.uri, []);
		return;
	}

	// 获取未使用的use语句
	const unusedUseStatements = PHPParser.getUnusedUseStatements(document);

	// 检查是否启用了诊断
	if (!isDiagnosticsEnabled()) {
		// 清除诊断信息
		diagnosticCollection.set(document.uri, []);
		return;
	}

	// 创建诊断数组
	const diagnostics: vscode.Diagnostic[] = unusedUseStatements.map(useStmt => {
		const startPos = document.positionAt(useStmt.start);
		const endPos = document.positionAt(useStmt.end);
		const range = new vscode.Range(startPos, endPos);

		const diagnostic = new vscode.Diagnostic(
			range,
			`Unused import: ${useStmt.className}`,
			vscode.DiagnosticSeverity.Warning
		);
		// 设置诊断源，确保与package.json中的配置匹配
		diagnostic.source = 'php-unused-remove';
		return diagnostic;
	});

	// 设置诊断信息
	diagnosticCollection.set(document.uri, diagnostics);
}

// This method is called when your extension is deactivated
export function deactivate() {
	// 清理诊断集合
	if (diagnosticCollection) {
		diagnosticCollection.clear();
		diagnosticCollection.dispose();
	}
}
