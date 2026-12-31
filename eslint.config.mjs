import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

/** Numbers, dates and lists for a reader come from shared's number-text and locale-text, which write what the platform cannot. */
const readersText = [
  { selector: 'CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]', message: 'Use numberText or dateText from @kurda/shared.' },
  {
    // A fixed tag reads parts for the code, not for a reader.
    selector: "NewExpression[callee.object.name='Intl'][callee.property.name=/^(NumberFormat|DateTimeFormat|ListFormat)$/][arguments.0][arguments.0.type!='Literal']",
    message: 'Use numberFormat, dateText or listText from @kurda/shared.',
  },
];

/** What a phone's engine does not know at all, so that code leaning on it works on this machine and in a browser only. */
const phonesLack = [
  {
    selector: "MemberExpression[object.name='Intl'][property.name=/^(DisplayNames|DurationFormat|ListFormat|Locale|PluralRules|RelativeTimeFormat|Segmenter)$/]",
    message: 'A phone has no such Intl; write it in shared for every language.',
  },
  { selector: "TSAsExpression[expression.name='Intl']", message: 'What the types do not offer here, a phone does not have.' },
];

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
    // The phone's words come from theme/Text, which sets Arabic-script languages larger; react-native's own would not. A
    // finger is followed on the phone's thread, so what it drags keeps up while the app is busy.
    files: ['mobile/App.tsx', 'mobile/src/**/*.{ts,tsx}', 'mobile/modules/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts', '**/*.test.tsx', 'mobile/src/theme/Text.tsx', 'mobile/src/theme/Scroll.tsx', 'mobile/src/theme/Alert.ts', 'mobile/src/theme/RefreshControl.tsx'],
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
            {
              name: 'react-native',
              importNames: ['ScrollView', 'FlatList', 'SectionList'],
              message: 'Import what scrolls from theme/Scroll, whose buttons answer while the keyboard is up.',
            },
            {
              name: 'react-native',
              importNames: ['Alert'],
              message: 'Ask with Alert from theme/Alert: Android’s own box says “OK” in every language and draws no answer in red.',
            },
            {
              name: 'react-native',
              importNames: ['RefreshControl'],
              message: 'Pull to refresh with theme/RefreshControl, which gives Android its own two colours.',
            },
            {
              name: 'react-native',
              importNames: ['PanResponder'],
              message: 'Follow a finger with react-native-gesture-handler, on the phone’s own thread, as theme/settle.ts and its users do.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[object.name='Animated'][property.name='Text']", message: 'Use AnimatedText from theme/Text.' },
        {
          selector: 'CallExpression[callee.name=/^(createAudioPlayer|useAudioPlayer)$/][arguments.length<2]',
          message: 'Make a player with PLAYER from recording/audioSession, so its end does not silence a take or a video on an iPhone.',
        },
        {
          // What is drawn is remembered by the build, which knows a hook by its name alone and would keep this one's first answer.
          selector: "CallExpression > MemberExpression.callee[property.name='use']",
          message: 'Name a hook kept in an object as one (`useSwitch`): called `use`, it is asked once and never again.',
        },
        ...readersText,
        ...phonesLack,
      ],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...readersText] },
  },
  {
    files: ['shared/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', ...readersText, ...phonesLack] },
  },
  {
    // Where numbers and dates are written.
    files: ['shared/src/{number-text,locale-text,date-tag}.ts'],
    rules: { 'no-restricted-syntax': ['error', ...phonesLack] },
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
