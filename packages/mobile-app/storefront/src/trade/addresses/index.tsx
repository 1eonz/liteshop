/** 地址簿分包，仅在用户明确选择保存后新增或更新。不从订单自动生成地址。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { AddressResponse, AddressUpdate } from '@liteshop/shared-types';
import StoreScreen from '../../features/store/StoreScreen';
import AddressFields from '../../features/address/AddressFields';
import { useAddresses } from '../../features/address/useAddresses';
import { useAddressChoice } from '../../features/address/useAddressChoice';
import { addressError, addressSummary, blankAddress, cleanAddress } from '../../features/address/model';
import { addressService } from '../../services/address';
import { Choice, Notice, Waiting } from '../../components/Feedback';
import ShopButton from '../../components/ShopButton';
import { feedback } from '../../words/feedback';
import { addressWords } from '../../words/address';
import { errorText } from '../../api/protocol';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { messages } from '../../i18n';
import './index.css';

/** 表单与目标编号一起保留，取消编辑时整份丢弃。 */
interface Draft {
  id?: string;
  body: AddressUpdate;
}

/** 复用地址字段，只有删除与保存进入服务端；默认地址由后台保证唯一。 */
function AddressBook() {
  const addresses = useAddresses();
  const [draft, setDraft] = useState<Draft>();
  const [removing, setRemoving] = useState('');
  const [validation, setValidation] = useState('');
  const save = useDebounceAction((input: Draft, id) => addressService.save(input.id, input.body, id));
  const remove = useDebounceAction(addressService.remove, 500);
  const picker = useAddressChoice(draft?.body, save.busy);

  /** 创建新地址或复制已有地址到独立表单，避免误写查询缓存。 */
  function editAddress(address?: AddressResponse) {
    setRemoving('');
    setValidation('');
    save.clearError();
    setDraft({
      id: address?.id,
      body: { ...cleanAddress(address ?? blankAddress), isDefault: address?.isDefault ?? false },
    });
  }

  /** 只有格式通过的地址才提交；错误和断网重试期间保留全部输入。 */
  function handleSave() {
    if (!draft || picker.choosing) return;
    const reason = addressError(draft.body);
    setValidation(reason);
    if (reason) return;
    const body = { ...cleanAddress(draft.body), isDefault: draft.body.isDefault };
    void save.run({ id: draft.id, body }).then((saved) => {
      if (!saved) return;
      setDraft(undefined);
      void addresses.refetch();
    });
  }

  /** 删除需要二次确认，成功后查询实际保存结果。 */
  function handleRemove() {
    void remove.run(removing).then((result) => {
      if (!result?.ok) return;
      setRemoving('');
      void addresses.refetch();
    });
  }

  if (draft) {
    return (
      <View className="shop-section">
        <Text className="shop-title">{draft.id ? addressWords.edit : addressWords.add}</Text>
        <AddressFields
          value={draft.body}
          disabled={save.busy}
          picker={picker}
          onChange={(value) => {
            setDraft({ ...draft, body: { ...value, isDefault: draft.body.isDefault } });
            setValidation('');
          }}
        />
        <Choice
          disabled={save.busy || picker.choosing}
          checked={draft.body.isDefault}
          onChange={(isDefault) => setDraft({ ...draft, body: { ...draft.body, isDefault } })}
        >
          {addressWords.makeDefault}
        </Choice>
        <Notice text={validation || save.error} />
        <View className="shop-actions">
          <ShopButton variant="plain" disabled={save.busy} onClick={() => setDraft(undefined)}>{feedback.cancel}</ShopButton>
          <ShopButton loading={save.busy} disabled={picker.choosing || save.cooling} onClick={handleSave}>{feedback.save}</ShopButton>
        </View>
      </View>
    );
  }
  if (addresses.isPending) return <Waiting />;
  // 写入后要等地址簿重新读取，不能继续用旧清单重复删除或打开已失效地址。
  if (addresses.isError) return (
    <Notice text={errorText(addresses.error)} retrying={addresses.isFetching}
      onRetry={() => void addresses.refetch({ cancelRefetch: false })} />
  );
  if (addresses.isFetching) return <Waiting />;
  return (
    <View className="address-book shop-stack">
      <Text className="shop-title">{messages.addresses}</Text>
      {addresses.data.items.length === 0 && <Text className="shop-note">{addressWords.empty}</Text>}
      {addresses.data.items.map((address) => (
        <View key={address.id} className="shop-section address-book__item">
          {address.isDefault && <Text className="shop-pill">{addressWords.standard}</Text>}
          <Text className="address-book__summary">{addressSummary(address)}</Text>
          {removing === address.id ? (
            <>
              <Text className="shop-note">{addressWords.deleteHint}</Text>
              <Notice text={remove.error} />
              <View className="shop-actions">
                <ShopButton variant="plain" disabled={remove.busy} onClick={() => setRemoving('')}>{feedback.cancel}</ShopButton>
                <ShopButton variant="danger" disabled={remove.cooling} loading={remove.busy} onClick={handleRemove}>{addressWords.remove}</ShopButton>
              </View>
            </>
          ) : (
            <View className="address-book__actions">
              <ShopButton variant="plain" disabled={remove.busy} onClick={() => editAddress(address)}>{feedback.edit}</ShopButton>
              <ShopButton variant="plain" className="address-book__delete"
                disabled={remove.busy} onClick={() => setRemoving(address.id)}>{feedback.delete}</ShopButton>
            </View>
          )}
        </View>
      ))}
      <ShopButton disabled={remove.busy} onClick={() => editAddress()}>{addressWords.add}</ShopButton>
    </View>
  );
}

/** 只有买家已登录时才查询地址。 */
export default function AddressBookPage() {
  return <StoreScreen buyerOnly>{() => <AddressBook />}</StoreScreen>;
}
