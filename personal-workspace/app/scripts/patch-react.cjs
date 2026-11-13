/* eslint-disable @typescript-eslint/no-require-imports */
const React = require("react")
if (!React.createContext) {
  React.createContext = () => ({})
}
if (React.default && !React.default.createContext) {
  React.default.createContext = React.createContext
}
