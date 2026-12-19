export function normalizePhone(value: string) {
  const stripped = value.replace(/[^\d+]/g, '');
  if (!stripped) return '';
  return stripped.startsWith('+') ? `+${stripped.slice(1).replace(/\+/g, '')}` : stripped;
}

export function validateName(value: string, label: string) {
  const trimmed = value.trim();
  if (trimmed.length < 2) return `Enter your ${label}`;
  if (trimmed.length > 40 || /\d/.test(trimmed)) return `${label} looks invalid`;
  return null;
}

export function validatePassword(value: string) {
  if (value.length < 8) return 'Use at least 8 characters';
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) return 'Use letters and a number';
  return null;
}

export function validateSignup(input: {
  firstName: string;
  lastName: string;
  channel: 'email' | 'phone';
  email: string;
  phone: string;
  password: string;
  adult: boolean;
  terms: boolean;
}) {
  const first = validateName(input.firstName, 'first name');
  if (first) return first;
  const last = validateName(input.lastName, 'last name');
  if (last) return last;
  if (input.channel === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return 'Enter a valid email';
  } else {
    const phone = normalizePhone(input.phone);
    if (!/^\+?\d{8,15}$/.test(phone)) return 'Enter a valid phone number';
  }
  const password = validatePassword(input.password);
  if (password) return password;
  if (!input.adult) return 'You need to be 18 or older';
  if (!input.terms) return 'Accept the terms to continue';
  return null;
}

export function formatDob(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function parseDob(input: string) {
  const trimmed = input.trim();
  const separated = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{4})$/.exec(trimmed);
  const digits = trimmed.replace(/\D/g, '');
  let day: number;
  let month: number;
  let year: number;
  if (separated) {
    day = Number(separated[1]);
    month = Number(separated[2]);
    year = Number(separated[3]);
  } else if (digits.length === 8) {
    day = Number(digits.slice(0, 2));
    month = Number(digits.slice(2, 4));
    year = Number(digits.slice(4));
  } else {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function displayDob(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

export function validateIdentity(input: { dob: string; address: string; city: string; postcode: string }) {
  const dob = parseDob(input.dob);
  if (!dob) {
    const digits = input.dob.replace(/\D/g, '');
    const shaped = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{4})$/.test(input.dob.trim()) || digits.length === 8;
    return shaped ? 'Check the date of birth' : 'Use the date format DD/MM/YYYY';
  }
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const beforeBirthday =
    now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
  if (beforeBirthday) age -= 1;
  if (age < 18) return 'You need to be 18 or older';
  if (age > 120) return 'Check the date of birth';
  if (input.address.trim().length < 4) return 'Enter your address';
  if (input.city.trim().length < 2) return 'Enter your city';
  if (input.postcode.trim().length < 3) return 'Enter your postcode';
  return null;
}

export function luhn(num: string) {
  if (!/^\d{13,19}$/.test(num)) return false;
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i -= 1) {
    let digit = num.charCodeAt(i) - 48;
    if (alt) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    alt = !alt;
  }
  return sum % 10 === 0;
}
