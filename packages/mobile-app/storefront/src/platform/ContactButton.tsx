/** 微信原生客服入口只由用户点击。组件没有业务参数，不发送页面卡片、路径、订单、私密标题或会话。 */
import { useState } from 'react';
import { Button, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { storeWords } from '../words/store';

/** 本地游客号不连接客服。平台不支持或打开失败时保留说明和门店公示的联系方式。 */
export default function ContactButton() {
  const [failed, setFailed] = useState(false);
  if (__LOCAL_SIMULATION__) return null;
  if (failed || !Taro.canIUse?.('button.open-type.contact')) {
    return <Text className="shop-note">{storeWords.contactUnavailable}</Text>;
  }
  return (
    <Button
      className="shop-button shop-button--soft"
      openType="contact"
      showMessageCard={false}
      onError={() => setFailed(true)}
    >
      {storeWords.wechatContact}
    </Button>
  );
}
