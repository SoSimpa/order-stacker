import imaplib
import email
from email.header import decode_header
from datetime import datetime, timedelta
from typing import List, Optional, Tuple
import base64


class GmailIMAPClient:
    def __init__(self, email_address: str, access_token: str):
        self.email_address = email_address
        self.access_token = access_token
        self.conn: Optional[imaplib.IMAP4_SSL] = None

    def connect(self):
        self.conn = imaplib.IMAP4_SSL("imap.gmail.com")
        auth_string = f"user={self.email_address}\1auth=Bearer {self.access_token}\1\1"
        self.conn.authenticate("XOAUTH2", lambda x: auth_string.encode())

    def search_messages(
        self,
        since: Optional[datetime] = None,
        before: Optional[datetime] = None,
        min_uid: Optional[int] = None,
    ) -> List[int]:
        if not self.conn:
            raise RuntimeError("Not connected")

        criteria = ["ALL"]
        if since:
            criteria.append(f'SINCE {since.strftime("%d-%b-%Y")}')
        if before:
            criteria.append(f'BEFORE {before.strftime("%d-%b-%Y")}')

        status, data = self.conn.uid("SEARCH", *criteria)
        if status != "OK":
            return []

        uids = [int(uid) for uid in data[0].split()] if data[0] else []
        if min_uid:
            uids = [u for u in uids if u > min_uid]
        return sorted(uids)

    def fetch_header(self, uid: int) -> Optional[email.message.Message]:
        status, data = self.conn.uid("FETCH", str(uid), "(BODY.PEEK[HEADER])")
        if status != "OK" or not data or not data[0]:
            return None
        raw = data[0][1]
        return email.message_from_bytes(raw)

    def fetch_full(self, uid: int) -> Optional[email.message.Message]:
        status, data = self.conn.uid("FETCH", str(uid), "(BODY.PEEK[])")
        if status != "OK" or not data or not data[0]:
            return None
        raw = data[0][1]
        return email.message_from_bytes(raw)

    def close(self):
        if self.conn:
            try:
                self.conn.logout()
            except Exception:
                pass
            self.conn = None

    @staticmethod
    def decode_subject(msg: email.message.Message) -> str:
        subject = msg.get("Subject", "")
        decoded_parts = decode_header(subject)
        result = []
        for part, encoding in decoded_parts:
            if isinstance(part, bytes):
                result.append(part.decode(encoding or "utf-8", errors="replace"))
            else:
                result.append(part)
        return "".join(result)
