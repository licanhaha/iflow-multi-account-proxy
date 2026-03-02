/**
 * 支持的模型类型
 */
export const MODELS = [
  'GLM-4.7',
  'GLM-5',
  'DeepSeek-V3.2',
  'iFlow-ROME-30BA3B(Preview)',
  'Qwen3-Coder-Plus',
  'Kimi-K2-Thinking',
  'MiniMax-M2.5',
  'MiniMax-M2.1',
  'Kimi-K2-0905',
  'Kimi-K2.5'
] as const;

export type ModelType = typeof MODELS[number];

/**
 * 模型上下文窗口大小
 */
export const MODEL_CONTEXT_SIZES: Record<ModelType, number> = {
  'GLM-4.7': 200000,
  'GLM-5': 200000,
  'DeepSeek-V3.2': 128000,
  'iFlow-ROME-30BA3B(Preview)': 256000,
  'Qwen3-Coder-Plus': 256000,
  'Kimi-K2-Thinking': 256000,
  'MiniMax-M2.5': 128000,
  'MiniMax-M2.1': 128000,
  'Kimi-K2-0905': 256000,
  'Kimi-K2.5': 262144,
};

/**
 * 默认模型
 */
export const DEFAULT_MODEL: ModelType = 'GLM-5';

/**
 * OpenAI 模型名称到 iFlow 模型名称的映射
 */
export const OPENAI_TO_IFLOW_MODEL_MAP: Record<string, ModelType> = {
  'gpt-4': 'GLM-5',
  'gpt-4-turbo': 'GLM-5',
  'gpt-4o': 'GLM-5',
  'gpt-3.5-turbo': 'GLM-4.7',
  'glm-4': 'GLM-4.7',
  'glm-5': 'GLM-5',
  'deepseek-v3': 'DeepSeek-V3.2',
  'deepseek-v3.2': 'DeepSeek-V3.2',
  'qwen3-coder': 'Qwen3-Coder-Plus',
  'kimi-k2': 'Kimi-K2.5',
  'kimi-k2.5': 'Kimi-K2.5',
  'minimax-m2.5': 'MiniMax-M2.5',
};

/**
 * 将请求中的模型名称转换为 iFlow 模型名称
 */
export function resolveModel(requestedModel?: string): ModelType {
  if (!requestedModel) {
    return DEFAULT_MODEL;
  }

  // 直接匹配
  if (MODELS.includes(requestedModel as ModelType)) {
    return requestedModel as ModelType;
  }
  
  // 通过映射表匹配（不区分大小写）
  const lowerModel = requestedModel.toLowerCase();
  for (const [key, value] of Object.entries(OPENAI_TO_IFLOW_MODEL_MAP)) {
    if (key.toLowerCase() === lowerModel) {
      return value;
    }
  }
  
  // 默认返回 GLM-5
  return DEFAULT_MODEL;
}

/**
 * 获取所有可用模型列表（OpenAI 格式）
 */
export function getAvailableModels(): Array<{
  id: string;
  object: 'model';
  created: number;
  owned_by: string;
}> {
  return MODELS.map(model => ({
    id: model,
    object: 'model' as const,
    created: Date.now(),
    owned_by: 'iflow',
  }));
}
