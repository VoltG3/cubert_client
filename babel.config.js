module.exports = api => {
  const isTest = api.env('test');
  return {
    presets: [
      '@babel/preset-env',
      ['@babel/preset-react', { runtime: 'automatic' }]
    ],
    plugins: isTest ? ['babel-plugin-dynamic-import-node'] : []
  };
};