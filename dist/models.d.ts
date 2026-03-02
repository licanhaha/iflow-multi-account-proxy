/**
 * 支持的模型类型
 */
export declare const MODELS: readonly ["GLM-4.7", "GLM-5", "DeepSeek-V3.2", "iFlow-ROME-30BA3B(Preview)", "Qwen3-Coder-Plus", "Kimi-K2-Thinking", "MiniMax-M2.5", "MiniMax-M2.1", "Kimi-K2-0905", "Kimi-K2.5"];
export type ModelType = typeof MODELS[number];
/**
 * 模型上下文窗口大小
 */
export declare const MODEL_CONTEXT_SIZES: Record<ModelType, number>;
/**
 * 默认模型
 */
export declare const DEFAULT_MODEL: ModelType;
/**
 * OpenAI 模型名称到 iFlow 模型名称的映射
 */
export declare const OPENAI_TO_IFLOW_MODEL_MAP: Record<string, ModelType>;
/**
 * 将请求中的模型名称转换为 iFlow 模型名称
 */
export declare function resolveModel(requestedModel?: string): ModelType;
/**
 * 获取所有可用模型列表（OpenAI 格式）
 */
export declare function getAvailableModels(): Array<{
    id: string;
    object: 'model';
    created: number;
    owned_by: string;
}>;
//# sourceMappingURL=models.d.ts.map