import {getNotificationsContext} from 'svelte-notifications';

export const errorText = (e, fallback = 'Something went wrong') => (e?.message?.length && e.message.length < 700 ? e.message : fallback);

export function useNotify() {
	const {addNotification} = getNotificationsContext();
	return (text, type = 'error') => addNotification({text, position: 'top-right', type, removeAfter: type === 'error' ? 4000 : 2000});
}
