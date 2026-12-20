import { BlockList, isIPv4, isIPv6 } from 'node:net';

// Loopback, dải riêng RFC 1918, IPv6 unique-local fc00::/7 và link-local fe80::/10.
// Mọi container cùng mạng Docker đều thuộc các dải này; tuyến dùng nó chỉ lộ việc một tên miền có thuộc đơn vị nào không.
const noiBo = new BlockList();
noiBo.addSubnet('127.0.0.0', 8, 'ipv4');
noiBo.addSubnet('10.0.0.0', 8, 'ipv4');
noiBo.addSubnet('172.16.0.0', 12, 'ipv4');
noiBo.addSubnet('192.168.0.0', 16, 'ipv4');
noiBo.addAddress('::1', 'ipv6');
noiBo.addSubnet('fc00::', 7, 'ipv6');
noiBo.addSubnet('fe80::', 10, 'ipv6');

/** Địa chỉ kết nối trực tiếp có thuộc máy này hoặc mạng nội bộ (kể cả mạng Docker) không. */
export function laDiaChiNoiBo(ip: string): boolean {
  const ipv4 = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIPv4(ipv4)) return noiBo.check(ipv4, 'ipv4');
  if (isIPv6(ip)) return noiBo.check(ip.split('%')[0] ?? ip, 'ipv6');
  return false;
}
