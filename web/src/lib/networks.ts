import type { Address } from 'viem';

export interface Eip712DomainCache {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: Address;
}

export interface NetworkProfile {
  key: 'qday_aevum' | 'local_anvil';
  name: string;
  shortName: string;
  chainId: number;
  rpcUrl: string;
  explorerUrl: string;
  nativeSymbol: string;
  tokenAddress: Address;
  routerAddress: Address;
  deployBlock: number;
  maxLogBlockRange: number;
  defaultDomain: Eip712DomainCache;
  defaultDecimals: number;
  defaultSymbol: string;
}

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as Address;
export const ANVIL_DEMO_MERCHANT_ADDRESS =
  '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Address;

// Verified live against https://rpc-test.qday.info (Chain ID 44005)
export const QDAY_AEVUM_TESTNET: NetworkProfile = {
  key: 'qday_aevum',
  name: 'QDay Aevum Testnet',
  shortName: 'QDay Aevum',
  chainId: 44005,
  rpcUrl: 'https://rpc-test.qday.info',
  explorerUrl: 'https://explorer-test.qday.info',
  nativeSymbol: 'tQDAY',
  tokenAddress: '0x456569838f1d43009A91ebA4263147Afd7233483',
  routerAddress: '0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6',
  deployBlock: 5310389,
  maxLogBlockRange: 900, // QDay RPC enforces max range: 1000 blocks per eth_getLogs
  defaultDomain: {
    name: 'tUSD8',
    version: '2',
    chainId: 44005,
    verifyingContract: '0x456569838f1d43009A91ebA4263147Afd7233483',
  },
  defaultDecimals: 6,
  defaultSymbol: 'tUSD8',
};

export const LOCAL_ANVIL_NETWORK: NetworkProfile = {
  key: 'local_anvil',
  name: 'Local Anvil EVM',
  shortName: 'Anvil 31337',
  chainId: 31337,
  rpcUrl: 'http://127.0.0.1:8545',
  explorerUrl: '',
  nativeSymbol: 'ETH',
  tokenAddress: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  routerAddress: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  deployBlock: 0,
  maxLogBlockRange: 50_000,
  defaultDomain: {
    name: 'Test USD8',
    version: '1',
    chainId: 31337,
    verifyingContract: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  },
  defaultDecimals: 8,
  defaultSymbol: 'tUSD8',
};

export const NETWORK_PRESETS: Record<NetworkProfile['key'], NetworkProfile> = {
  qday_aevum: QDAY_AEVUM_TESTNET,
  local_anvil: LOCAL_ANVIL_NETWORK,
};

export const ERC3009_ABI = [
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'version', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'DOMAIN_SEPARATOR', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'authorizationState',
    stateMutability: 'view',
    inputs: [
      { name: 'authorizer', type: 'address' },
      { name: 'nonce', type: 'bytes32' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'transfer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'mint',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'receiveWithAuthorization',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' },
      { name: 'nonce', type: 'bytes32' },
      { name: 'v', type: 'uint8' },
      { name: 'r', type: 'bytes32' },
      { name: 's', type: 'bytes32' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'cancelAuthorization',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'authorizer', type: 'address' },
      { name: 'nonce', type: 'bytes32' },
      { name: 'v', type: 'uint8' },
      { name: 'r', type: 'bytes32' },
      { name: 's', type: 'bytes32' },
    ],
    outputs: [],
  },
] as const;

// Standard deterministic Anvil dev accounts (Chain ID 31337 local testing only)
export const ANVIL_DEMO_MERCHANT_PK =
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d' as const;
export const ANVIL_DEMO_RELAYER_PK =
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a' as const;

export const GLYPH_ROUTER_ABI = [
  {
    type: 'function',
    name: 'GLYPH_TAG',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'token',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'address' }],
  },
  {
    type: 'function',
    name: 'computeCommitmentNonce',
    stateMutability: 'pure',
    inputs: [
      { name: 'merchant', type: 'address' },
      { name: 'maxRelayerFee', type: 'uint256' },
      { name: 'memoHash', type: 'bytes32' },
      { name: 'salt', type: 'bytes16' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'computeReceiptId',
    stateMutability: 'pure',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'nonce', type: 'bytes32' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'cancelledNonces',
    stateMutability: 'view',
    inputs: [
      { name: 'authorizer', type: 'address' },
      { name: 'nonce', type: 'bytes32' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'receipts',
    stateMutability: 'view',
    inputs: [{ name: 'receiptId', type: 'bytes32' }],
    outputs: [
      { name: 'from', type: 'address' },
      { name: 'merchant', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'relayerFee', type: 'uint256' },
      { name: 'memoHash', type: 'bytes32' },
      { name: 'settledAt', type: 'uint64' },
      { name: 'refunded', type: 'bool' },
    ],
  },
  {
    type: 'function',
    name: 'settleGlyph',
    stateMutability: 'nonpayable',
    inputs: [
      {
        name: 'p',
        type: 'tuple',
        components: [
          { name: 'from', type: 'address' },
          { name: 'merchant', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'maxRelayerFee', type: 'uint256' },
          { name: 'actualRelayerFee', type: 'uint256' },
          { name: 'memoHash', type: 'bytes32' },
          { name: 'salt', type: 'bytes16' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
          { name: 'v', type: 'uint8' },
          { name: 'r', type: 'bytes32' },
          { name: 's', type: 'bytes32' },
        ],
      },
    ],
    outputs: [{ name: 'receiptId', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'settleBatch',
    stateMutability: 'nonpayable',
    inputs: [
      {
        name: 'payloads',
        type: 'tuple[]',
        components: [
          { name: 'from', type: 'address' },
          { name: 'merchant', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'maxRelayerFee', type: 'uint256' },
          { name: 'actualRelayerFee', type: 'uint256' },
          { name: 'memoHash', type: 'bytes32' },
          { name: 'salt', type: 'bytes16' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
          { name: 'v', type: 'uint8' },
          { name: 'r', type: 'bytes32' },
          { name: 's', type: 'bytes32' },
        ],
      },
    ],
    outputs: [
      { name: 'succeeded', type: 'uint256' },
      { name: 'failed', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'cancelGlyph',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'nonce', type: 'bytes32' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'refundGlyph',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'receiptId', type: 'bytes32' }],
    outputs: [],
  },
  {
    type: 'event',
    name: 'GlyphSettled',
    inputs: [
      { indexed: true, name: 'receiptId', type: 'bytes32' },
      { indexed: true, name: 'from', type: 'address' },
      { indexed: true, name: 'merchant', type: 'address' },
      { indexed: false, name: 'nonce', type: 'bytes32' },
      { indexed: false, name: 'amount', type: 'uint256' },
      { indexed: false, name: 'relayerFee', type: 'uint256' },
      { indexed: false, name: 'relayer', type: 'address' },
      { indexed: false, name: 'memoHash', type: 'bytes32' },
    ],
  },
  {
    type: 'event',
    name: 'GlyphBatchItemFailed',
    inputs: [
      { indexed: true, name: 'index', type: 'uint256' },
      { indexed: true, name: 'nonce', type: 'bytes32' },
      { indexed: true, name: 'from', type: 'address' },
      { indexed: false, name: 'reason', type: 'bytes' },
    ],
  },
  {
    type: 'event',
    name: 'GlyphCancelled',
    inputs: [
      { indexed: true, name: 'authorizer', type: 'address' },
      { indexed: true, name: 'nonce', type: 'bytes32' },
    ],
  },
  {
    type: 'event',
    name: 'GlyphRefunded',
    inputs: [
      { indexed: true, name: 'receiptId', type: 'bytes32' },
      { indexed: true, name: 'merchant', type: 'address' },
      { indexed: true, name: 'buyer', type: 'address' },
      { indexed: false, name: 'amount', type: 'uint256' },
    ],
  },
  { type: 'error', name: 'ZeroAddress', inputs: [] },
  { type: 'error', name: 'FeeExceedsMax', inputs: [] },
  { type: 'error', name: 'FeeExceedsAmount', inputs: [] },
  { type: 'error', name: 'GlyphAlreadyCancelled', inputs: [] },
  { type: 'error', name: 'GlyphAlreadySettled', inputs: [] },
  { type: 'error', name: 'AlreadyRefunded', inputs: [] },
  { type: 'error', name: 'ReceiptNotFound', inputs: [] },
  { type: 'error', name: 'UnauthorizedMerchant', inputs: [] },
  { type: 'error', name: 'TransferFailed', inputs: [] },
  { type: 'error', name: 'OnlySelf', inputs: [] },
  { type: 'error', name: 'Reentrancy', inputs: [] },
] as const;

export function explorerTxUrl(explorerUrl: string, txHash: string): string {
  if (!explorerUrl) return '';
  return `${explorerUrl.replace(/\/$/, '')}/tx/${txHash}`;
}

export function explorerAddressUrl(explorerUrl: string, address: string): string {
  if (!explorerUrl) return '';
  return `${explorerUrl.replace(/\/$/, '')}/address/${address}`;
}
