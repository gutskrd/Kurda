import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'],
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // A hook that reads a value it does not list keeps the value from an earlier render and acts on stale state.
    files: ['web/src/**/*.{ts,tsx}', 'mobile/App.tsx', 'mobile/src/**/*.{ts,tsx}', 'mobile/modules/**/*.{ts,tsx}', 'admin/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    // The phone's words come from theme/Text, which sets Arabic-script languages larger; react-native's own would not.
    files: ['mobile/App.tsx', 'mobile/src/**/*.{ts,tsx}', 'mobile/modules/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts', '**/*.test.tsx', 'mobile/src/theme/Text.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: 'Import Text and TextInput from theme/Text, which sizes every script.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[object.name='Animated'][property.name='Text']", message: 'Use AnimatedText from theme/Text.' },
      ],
    },
  },
  {
    // Config must stay the single source of environment truth.
    // api/src/config/env.ts opts out via a file-level eslint-disable.
    files: ['api/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: 'Read configuration via loadConfig() from config/env.ts, not process.env.',
        },
        {
          // A hand-written type beside a schema drifts from what the validator checked (plugins/zod-provider.ts).
          selector: "TSAsExpression > MemberExpression.expression[object.name=/^(req|request)$/][property.name=/^(body|params|query)$/]",
          message: 'Declare a schema for this part and read it typed through zodRoutes(); for a part no schema checks, use uncheckedString().',
        },
      ],
    },
  },
);
