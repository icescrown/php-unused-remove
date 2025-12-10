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
        const lines = text.split('\n');
        
        for (let lineNum = 0; lineNum < lines.length; lineNum++) {
            const line = lines[lineNum];
            
            // 匹配普通use语句，使用正确转义的正则表达式
            const singleUseRegex = /^\s*use\s+([\w\\]+)(?:\s+as\s+([\w]+))?\s*;/;
            const singleMatch = line.match(singleUseRegex);
            if (singleMatch) {
                const className = singleMatch[1];
                const alias = singleMatch[2];
                const fullText = singleMatch[0];
                const start = text.indexOf(fullText);
                const end = start + fullText.length;
                
                // 提取别名，正确处理反斜杠
                const classAlias = alias || className.split('\\').pop() || className;
                
                useStatements.push({
                    line: lineNum,
                    start,
                    end,
                    fullText,
                    className,
                    alias: classAlias
                });
                continue;
            }
            
            // 匹配分组use语句，使用正确转义的正则表达式
            const groupUseRegex = /^\s*use\s+([\w\\]+)\s*\{\s*([\w\\,\s]+)\s*\}\s*;/;
            const groupMatch = line.match(groupUseRegex);
            if (groupMatch) {
                const namespace = groupMatch[1];
                const classListStr = groupMatch[2];
                const fullText = groupMatch[0];
                const start = text.indexOf(fullText);
                const end = start + fullText.length;
                
                // 解析类列表
                const classList = classListStr.split(',').map(c => c.trim()).filter(c => c !== '');
                
                // 为每个类生成独立的use语句
                for (const className of classList) {
                    // 构建完整类名，正确处理反斜杠
                    const fullClassName = `${namespace}\\${className}`;
                    // 提取别名，正确处理反斜杠
                    const classAlias = className.split('\\').pop() || className;
                    
                    useStatements.push({
                        line: lineNum,
                        start,
                        end,
                        fullText,
                        className: fullClassName,
                        alias: classAlias
                    });
                }
            }
        }
        
        return useStatements;
    }
    
    /**
     * 检测文件中是否使用了指定的类名或别名
     */
    static isClassUsed(document: vscode.TextDocument, alias: string): boolean {
        const text = document.getText();
        
        // 创建一个不包含use语句的文本副本
        let textWithoutUse = text;
        
        // 移除普通use语句，使用正确转义的正则表达式
        const singleUseRegex = /use\s+[\w\\]+(?:\s+as\s+[\w]+)?\s*;/g;
        textWithoutUse = textWithoutUse.replace(singleUseRegex, '');
        
        // 移除分组use语句，使用正确转义的正则表达式
        const groupUseRegex = /use\s+[\w\\]+\s*\{\s*[\w\\,\s]+\s*\}\s*;/g;
        textWithoutUse = textWithoutUse.replace(groupUseRegex, '');
        
        // 检查别名是否在剩余文本中出现
        return textWithoutUse.includes(alias);
    }
    
    /**
     * 获取未使用的use语句
     */
    static getUnusedUseStatements(document: vscode.TextDocument): UseStatement[] {
        const allUseStatements = this.parseUseStatements(document);
        const unusedUseStatements: UseStatement[] = [];
        
        for (const stmt of allUseStatements) {
            if (!this.isClassUsed(document, stmt.alias)) {
                unusedUseStatements.push(stmt);
            }
        }
        
        return unusedUseStatements;
    }
}