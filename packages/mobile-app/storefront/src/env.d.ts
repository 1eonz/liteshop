/** 以下常量由 Taro 在编译阶段替换。业务模块无须自行读取进程或判断本机域名。 */
declare const __LOCAL_SIMULATION__: boolean;
declare const __API_BASE__: string;

declare module '*.png' {
  const path: string;
  export default path;
}
declare module '*.jpg' {
  const path: string;
  export default path;
}
