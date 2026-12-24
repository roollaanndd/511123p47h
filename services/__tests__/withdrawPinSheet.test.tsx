// withdrawPinSheet.test.tsx: alur PIN di layar Tarik Dana (SEC-05).
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pinApi = vi.hoisted(() => ({ setAgentPin: vi.fn(), resetAgentPin: vi.fn(), requestPinReset: vi.fn() }));
vi.mock('../agentPin', async (orig) => ({ ...(await orig<object>()), ...pinApi }));
import WithdrawPinSheet from '../../components/agent/WithdrawPinSheet';

const type = async (label: string, v: string) => {
  const input = await screen.findByLabelText(label) as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { value: v } });
};
const open = (onSubmit: (p: string) => Promise<{ code?: string; error: string } | null>) =>
  render(<WithdrawPinSheet open amountLabel="Rp 500.000" onSubmit={onSubmit} onClose={vi.fn()} />);

beforeEach(() => { Object.values(pinApi).forEach(f => f.mockReset().mockResolvedValue({})); });

describe('WithdrawPinSheet', () => {
  it('mengirim PIN begitu 6 digit terisi, sekali saja', async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    open(onSubmit);
    expect(screen.getByText('Tarik dana Rp 500.000')).toBeTruthy();
    await type('PIN 6 digit', '482915');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('482915'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('PIN salah menampilkan sisa percobaan dan mengosongkan kolom', async () => {
    open(vi.fn().mockResolvedValue({ code: 'PIN_INVALID', error: 'PIN salah. Sisa 4 percobaan.' }));
    await type('PIN 6 digit', '111222');
    expect((await screen.findByRole('alert')).textContent).toContain('Sisa 4 percobaan');
    expect((screen.getByLabelText('PIN 6 digit') as HTMLInputElement).value).toBe('');
  });

  it('belum punya PIN: buat, ulangi, lalu penarikan diteruskan dengan PIN baru', async () => {
    const onSubmit = vi.fn().mockResolvedValueOnce({ code: 'PIN_NOT_SET', error: 'x' }).mockResolvedValueOnce(null);
    open(onSubmit);
    await type('PIN 6 digit', '482915');
    await screen.findByLabelText('PIN baru 6 digit');
    await type('PIN baru 6 digit', '739104');
    await type('Ulangi PIN 6 digit', '739104');
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith('739104'));
    expect(pinApi.setAgentPin).toHaveBeenCalledWith('739104');
  });

  it('lupa PIN: kode email, PIN baru, lalu lanjut', async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    open(onSubmit);
    fireEvent.click(screen.getByText(/Lupa PIN/));
    await screen.findByLabelText('Kode reset 6 digit');
    await type('Kode reset 6 digit', '123987');
    await type('PIN baru 6 digit', '739104');
    await type('Ulangi PIN 6 digit', '739104');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('739104'));
    expect(pinApi.resetAgentPin).toHaveBeenCalledWith('123987', '739104');
  });
});
