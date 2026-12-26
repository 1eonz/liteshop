/** 以下常量由 Taro 在编译阶段替换。业务模块无须自行读取进程或判断本机域名。 */
declare const __LOCAL_SIMULATION__: boolean;
/** 仅正式 H5 为 true，禁止在运行时由路由、会话或门店开关扩大访问范围。 */
declare const __PUBLIC_BROWSE_ONLY__: boolean;
declare const __API_ORIGIN__: string;
declare const __MERCHANT_ID__: string;
declare const __SHOP_CODE__: string;

declare module '*.png' {
  const path: string;
  export default path;
}
declare module '*.jpg' {
  const path: string;
  export default path;
}
