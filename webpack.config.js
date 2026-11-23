const path = require('path');
const fs = require('fs');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

module.exports = (env, argv) => {
  const production = argv.mode === 'production';
  const mode = production ? 'production' : 'development';
  process.env.BABEL_ENV = mode;
  require('dotenv').config({ path: path.join(__dirname, production ? '.env.production' : '.env') });
  const exposedEnv = { NODE_ENV: mode, PUBLIC_URL: '' };
  Object.keys(process.env).filter(key => key.startsWith('REACT_APP_')).forEach(key => {
    exposedEnv[key] = process.env[key];
  });

  class PublicAssetsPlugin {
    apply(compiler) {
      compiler.hooks.thisCompilation.tap('PublicAssetsPlugin', compilation => {
        compilation.hooks.processAssets.tap({
          name: 'PublicAssetsPlugin',
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL
        }, () => {
          const publicDir = path.join(__dirname, 'public');
          const copy = (dir, prefix = '') => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
              const name = prefix + entry.name;
              const file = path.join(dir, entry.name);
              if (entry.isDirectory()) copy(file, name + '/');
              else if (entry.isFile() && name !== 'index.html' && name !== 'htaccess.conf' && !name.endsWith('.php')) {
                compilation.emitAsset(name, new webpack.sources.RawSource(fs.readFileSync(file)));
              }
            }
          };
          copy(publicDir);
          if (production) compilation.emitAsset('.htaccess', new webpack.sources.RawSource(fs.readFileSync(path.join(publicDir, 'htaccess.conf'))));
        });
      });
    }
  }

  return {
    mode,
    entry: './src/index.js',
    output: { path: path.resolve(__dirname, 'build'), filename: '[name].[contenthash].js', publicPath: '/', clean: true },
    devtool: production ? false : 'eval-source-map',
    resolve: { extensions: ['.js', '.jsx', '.json'] },
    module: { rules: [
      { test: /\.[jt]sx?$/, exclude: /node_modules/, use: 'babel-loader' },
      { test: /\.css$/, use: [production ? MiniCssExtractPlugin.loader : 'style-loader', 'css-loader'] },
      { test: /\.(png|svg|jpe?g|gif|webp|ico|woff2?)$/i, type: 'asset/resource', generator: { filename: 'assets/[name].[contenthash][ext]' } }
    ] },
    plugins: [
      new PublicAssetsPlugin(),
      new HtmlWebpackPlugin({ templateContent: () => fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8').replace(/%PUBLIC_URL%/g, '') }),
      new webpack.DefinePlugin({ 'process.env': JSON.stringify(exposedEnv) }),
      ...(production ? [new MiniCssExtractPlugin({ filename: '[name].[contenthash].css' })] : [])
    ],
    devServer: {
      static: false,
      port: process.env.PORT ? Number(process.env.PORT) : 3000,
      hot: true,
      compress: true,
      historyApiFallback: { rewrites: [{ from: /^\/api(?:\/|$)/, to: context => context.parsedUrl.pathname }] },
      proxy: [{ context: ['/api'], target: 'http://localhost:3001', changeOrigin: true, ws: true }]
    }
  };
};