import * as vscode from 'vscode';

export interface UseStatement {
    line: number;
    start: number;
    end: number;
    fullText: string;
    className: string;
    alias: string;
}

export class PHPParser {
    /**
     * 解析PHP文件中的所有use语句
     */
    static parseUseStatements(document: vscode.TextDocument): UseStatement[] {
        const useStatements: UseStatement[] = [];
        const text = document.getText();
        
        // 匹配use语句的正则表达式
        const useRegex = /use\s+([\w\\]+)(?:\s+as\s+([\w]+))?\s*;|use\s+([\w\\]+)\s*\{\s*([\w\\,\s]+)\s*\}\s*;/g;
        let match: RegExpExecArray | null;
        
        while ((match = useRegex.exec(text)) !== null) {
            if (match[1]) {
                // 单个use语句，如：use Namespace\Class;
                // 或：use Namespace\Class as Alias;
                const className = match[1];
                const alias = match[2] || className.split('\\').pop() || '';
                const startPos = document.positionAt(match.index);
                const endPos = document.positionAt(match.index + match[0].length);
                
                useStatements.push({
                    line: startPos.line,
                    start: match.index,
                    end: match.index + match[0].length,
                    fullText: match[0],
                    className: className,
                    alias: alias
                });
            } else if (match[3] && match[4]) {
                // 分组use语句，如：use Namespace\{Class1, Class2};
                const namespacePrefix = match[3];
                const classList = match[4].split(',').map(c => c.trim());
                const startPos = document.positionAt(match.index);
                
                // 保存match的值到局部变量，避免TypeScript null检查错误
                const currentMatch = match;
                
                classList.forEach(className => {
                    const fullClassName = `${namespacePrefix}\${className}`;
                    const alias = className.split('\\').pop() || '';
                    
                    useStatements.push({
                        line: startPos.line,
                        start: currentMatch.index,
                        end: currentMatch.index + currentMatch[0].length,
                        fullText: currentMatch[0],
                        className: fullClassName,
                        alias: alias
                    });
                });
            }
        }
        
        return useStatements;
    }
    
    /**
     * 检测文件中是否使用了指定的类名或别名
     */
    static isClassUsed(document: vscode.TextDocument, alias: string): boolean {
        const text = document.getText();
        
        // 排除use语句本身
        const useRegex = /use\s+[\w\\]+(?:\s+as\s+[\w]+)?\s*;|use\s+[\w\\]+\s*\{\s*[\w\\,\s]+\s*\}\s*;/g;
        const textWithoutUse = text.replace(useRegex, '');
        
        // 检查类名是否被使用
        // 匹配类名作为标识符，前面可以是空格、括号、->、::等
        const classUseRegex = new RegExp(`\\b${alias}\\b`, 'g');
        return classUseRegex.test(textWithoutUse);
    }
    
    /**
     * 获取未使用的use语句
     */
    static getUnusedUseStatements(document: vscode.TextDocument): UseStatement[] {
        const allUseStatements = this.parseUseStatements(document);
        const unusedUseStatements: UseStatement[] = [];
        
        allUseStatements.forEach(useStmt => {
            if (!this.isClassUsed(document, useStmt.alias)) {
                unusedUseStatements.push(useStmt);
            }
        });
        
        return unusedUseStatements;
    }
}
