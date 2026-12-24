import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useEngineState } from '../../app/EngineProvider';
import { paths } from '../../app/paths';
import type { Address, Session } from '../../engine/contract';
import { HandTag } from '../../components/HandTag';
import form from '../../components/Form.module.css';
import { useEngineData } from '../../hooks/useEngineData';
import { formErrors } from '../../lib/formErrors';
import { duration, ease, exitFactor, useCalmMotion } from '../../motion';
import { useT } from '../../i18n';
import { Screen } from '../../screens/Screen';
import { SignedIn } from '../auth/SignedIn';
import { AddressForm } from './AddressForm';
import styles from './AddressBook.module.css';

/** Delivery addresses (FR11): add, edit, remove and choose the default one. */
export default function AddressBook() {
  const t = useT();
  return <SignedIn title={t('addr.title')}>{(session) => <AddressPage session={session} />}</SignedIn>;
}

function AddressPage({ session }: { session: Session }) {
  const engine = useEngineState();
  const calm = useCalmMotion();
  const t = useT();
  const customer = session.account.role === 'customer';
  const addresses = useEngineData(customer ? `addresses:${session.account.id}` : null, (e) => e.listAddresses());
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  // What just happened, for the status line; `saved` leads it with the hand tag Siap.
  const [said, setSaid] = useState<{ text: string; saved?: boolean }>();
  const [problem, setProblem] = useState<string>();
  const list = addresses.data ?? [];

  async function act(run: () => Promise<unknown>, done: string) {
    setProblem(undefined);
    try {
      await run();
      setSaid({ text: done });
      addresses.reload();
    } catch (error) {
      setProblem(formErrors(error, t).form);
    }
  }
  const client = engine.status === 'ready' ? engine.engine : null;

  const back = (
    <Link to={paths.account} className={styles.back}>
      {t('addr.yourAccount')}
    </Link>
  );

  if (!customer) {
    return (
      <Screen narrow title={t('addr.title')} requirements={['FR11']} plaque={{ size: 'title' }}>
        {back}
        <p>{t('addr.customersOnly')}</p>
      </Screen>
    );
  }

  const move = calm
    ? { initial: false as const, exit: { opacity: 0, transition: { duration: 0 } } }
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0, transition: { duration: duration.quick, ease: ease.out } },
        exit: { opacity: 0, transition: { duration: duration.quick * exitFactor, ease: ease.inOut } },
      };

  return (
    <Screen
      narrow
      title={t('addr.title')}
      requirements={['FR11']}
      plaque={{ size: 'title', meta: <p>{t('addr.lead')}</p> }}
    >
      {back}
      <p role="status" className={said ? form.done : 'visually-hidden'}>
        {said?.saved && <HandTag word="Siap" />}
        {said?.text}
      </p>
      {problem && (
        <p role="alert" className={form.problem}>
          {problem}
        </p>
      )}
      {addresses.data && list.length === 0 && editing !== 'new' && <p className={form.lead}>{t('addr.none')}</p>}
      {list.length > 0 && (
        <ul className={styles.list} aria-label={t('addr.saved')}>
          <AnimatePresence initial={false}>
            {list.map((address) => (
              <motion.li key={address.id} className={styles.row} layout={calm ? false : 'position'} {...move}>
                {editing === address.id ? (
                  <div className={styles.editing}>
                    <AddressForm
                      title={t('addr.edit', { label: address.label })}
                      address={address}
                      onCancel={() => setEditing(null)}
                      onSave={async (input) => {
                        await client!.updateAddress(address.id, input);
                        setEditing(null);
                        setSaid({ text: t('addr.savedLabel', { label: input.label }), saved: true });
                        addresses.reload();
                      }}
                    />
                  </div>
                ) : (
                  <AddressRow
                    address={address}
                    nextDefault={address.is_default ? list.filter((a) => a.id !== address.id).at(-1)?.label : undefined}
                    onEdit={() => {
                      setSaid(undefined);
                      setEditing(address.id);
                    }}
                    onMakeDefault={() =>
                      act(() => client!.setDefaultAddress(address.id), t('addr.nowDefault', { label: address.label }))
                    }
                    onRemove={() =>
                      act(() => client!.removeAddress(address.id), t('addr.removed', { label: address.label }))
                    }
                  />
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {editing === 'new' ? (
        <AddressForm
          title={t('addr.add')}
          firstOne={list.length === 0}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            await client!.addAddress(input);
            setEditing(null);
            setSaid({ text: t('addr.savedLabel', { label: input.label }), saved: true });
            addresses.reload();
          }}
        />
      ) : (
        addresses.data && (
          <button
            type="button"
            className={list.length === 0 ? form.primary : form.secondary}
            onClick={() => {
              setSaid(undefined);
              setEditing('new');
            }}
          >
            {t('addr.add')}
          </button>
        )
      )}
    </Screen>
  );
}

function AddressRow({
  address,
  nextDefault,
  onEdit,
  onMakeDefault,
  onRemove,
}: {
  address: Address;
  /** The address that becomes the default if this default one is removed: the most recently added of the rest (FR11). */
  nextDefault?: string;
  onEdit: () => void;
  onMakeDefault: () => void;
  onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const questionId = useId();
  const removeRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const t = useT();
  useEffect(() => {
    if (asking) keepRef.current?.focus();
  }, [asking]);

  return (
    <>
      <p className={styles.label}>
        {address.label}
        {address.is_default && <span className={styles.default}>{t('addr.default')}</span>}
      </p>
      <address className={styles.lines}>
        {address.line1}
        {address.line2 && (
          <>
            <br />
            {address.line2}
          </>
        )}
        <br />
        {address.postcode} {address.city}
      </address>
      <div className={styles.actions}>
        <button
          type="button"
          className={form.text}
          onClick={onEdit}
          aria-label={t('addr.edit', { label: address.label })}
        >
          {t('addr.editButton')}
        </button>
        {!address.is_default && (
          <button
            type="button"
            className={form.text}
            onClick={onMakeDefault}
            aria-label={t('addr.makeDefaultLabel', { label: address.label })}
          >
            {t('addr.makeDefault')}
          </button>
        )}
        {!asking && (
          <button
            ref={removeRef}
            type="button"
            className={form.textDanger}
            onClick={() => setAsking(true)}
            aria-label={t('addr.removeLabel', { label: address.label })}
          >
            {t('addr.remove')}
          </button>
        )}
      </div>
      {/* Removing can't be undone, and removing the default moves the default, so it asks first. */}
      {asking && (
        <div className={styles.confirm} role="group" aria-labelledby={questionId}>
          <p id={questionId}>
            {t('addr.removeAsk', { label: address.label })}
            {address.is_default && nextDefault && t('addr.becomesDefault', { label: nextDefault })}
          </p>
          <div className={form.actions}>
            <button type="button" className={form.textDanger} onClick={onRemove}>
              {t('addr.remove')}
            </button>
            <button
              ref={keepRef}
              type="button"
              className={form.text}
              onClick={() => {
                setAsking(false);
                requestAnimationFrame(() => removeRef.current?.focus());
              }}
            >
              {t('addr.keep')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
