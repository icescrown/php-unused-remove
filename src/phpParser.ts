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
        
        // 使用正则表达式匹配所有use语句
        const useRegex = /use\s+([\w\\]+)(?:\s+as\s+([\w]+))?\s*;|use\s+([\w\\]+)\s*\{\s*([\w\\,\s]+)\s*\}\s*;/g;
        let match: RegExpExecArray | null;
        
        while ((match = useRegex.exec(text)) !== null) {
            const [fullMatch, singleClassName, singleAlias, groupNamespace, groupClasses] = match;
            const matchStart = match.index;
            const matchEnd = matchStart + fullMatch.length;
            const line = document.positionAt(matchStart).line;
            
            if (singleClassName) {
                // 单个use语句
                const alias = singleAlias || singleClassName.split('\\').pop() || '';
                useStatements.push({
                    line,
                    start: matchStart,
                    end: matchEnd,
                    fullText: fullMatch,
                    className: singleClassName,
                    alias
                });
            } else if (groupNamespace && groupClasses) {
                // 分组use语句
                const classList = groupClasses.split(',').map(c => c.trim());
                classList.forEach(className => {
                    useStatements.push({
                        line,
                        start: matchStart,
                        end: matchEnd,
                        fullText: fullMatch,
                        className: `${groupNamespace}\\${className}`,
                        alias: className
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
        const useRegex = /use\s+([\w\\]+)(?:\s+as\s+([\w]+))?\s*;|use\s+([\w\\]+)\s*\{\s*([\w\\,\s]+)\s*\}\s*;/g;
        const textWithoutUse = text.replace(useRegex, '');
        
        // 使用includes检查，简单可靠
        return textWithoutUse.includes(alias);
    }
    
    /**
     * 获取未使用的use语句
     */
    static getUnusedUseStatements(document: vscode.TextDocument): UseStatement[] {
        const allUseStatements = this.parseUseStatements(document);
        const unusedUseStatements: UseStatement[] = [];
        const processedStatements = new Set<string>();
        
        // 遍历所有use语句，找出未使用的
        allUseStatements.forEach(useStmt => {
            // 检查该use语句是否被使用
            if (!this.isClassUsed(document, useStmt.alias)) {
                // 检查是否已经添加过该完整use语句
                if (!processedStatements.has(useStmt.fullText)) {
                    unusedUseStatements.push(useStmt);
                    processedStatements.add(useStmt.fullText);
                }
            }
        });
        
        return unusedUseStatements;
    }
}