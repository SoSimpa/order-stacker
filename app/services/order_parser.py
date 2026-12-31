import re
from datetime import datetime
from typing import Optional, Dict, Any, List
from bs4 import BeautifulSoup
from email.message import Message
import json


class LLMParserFallback:
    """Interface for LLM-based parsing of unrecognized email templates.
    Implement the parse method in a concrete subclass that calls an LLM.
    """

    async def parse(self, subject: str, body_text: str, html: Optional[str] = None) -> Optional[Dict[str, Any]]:
        raise NotImplementedError("Subclass must implement LLM parsing")


class OrderParser:
    MERCHANT_PATTERNS = [
        r"from\s+([A-Z][A-Za-z0-9\s&]+)",
        r"order from\s+([A-Z][A-Za-z0-9\s&]+)",
        r"([A-Z][A-Za-z0-9\s&]+)\s+order confirmation",
    ]

    ORDER_NUMBER_PATTERNS = [
        r"order\s*#?\s*([A-Z0-9\-]+)",
        r"order number[:\s]+([A-Z0-9\-]+)",
        r"confirmation\s*#?\s*([A-Z0-9\-]+)",
    ]

    AMOUNT_PATTERNS = [
        r"total[:\s]*\$?([0-9,]+\.?[0-9]*)",
        r"amount[:\s]*\$?([0-9,]+\.?[0-9]*)",
        r"\$([0-9,]+\.?[0-9]*)",
    ]

    def __init__(self, llm_fallback: Optional[LLMParserFallback] = None):
        self.llm_fallback = llm_fallback

    def _clean_html(self, html: str) -> str:
        soup = BeautifulSoup(html, "html.parser")
        for tag in soup(["script", "style"]):
            tag.decompose()
        return soup.get_text(separator=" ", strip=True)

    def _extract_with_patterns(self, text: str, patterns: List[str]) -> Optional[str]:
        for pat in patterns:
            m = re.search(pat, text, re.IGNORECASE)
            if m:
                return m.group(1).strip()
        return None

    def parse_email(self, msg: Message) -> Optional[Dict[str, Any]]:
        subject = msg.get("Subject", "") or ""
        body_text = ""
        html = None

        if msg.is_multipart():
            for part in msg.walk():
                ctype = part.get_content_type()
                if ctype == "text/plain":
                    payload = part.get_payload(decode=True)
                    if payload:
                        body_text += payload.decode(errors="replace")
                elif ctype == "text/html" and not html:
                    payload = part.get_payload(decode=True)
                    if payload:
                        html = payload.decode(errors="replace")
        else:
            payload = msg.get_payload(decode=True)
            if payload:
                if msg.get_content_type() == "text/html":
                    html = payload.decode(errors="replace")
                else:
                    body_text = payload.decode(errors="replace")

        text = body_text or (self._clean_html(html) if html else "")

        merchant = self._extract_with_patterns(subject + " " + text, self.MERCHANT_PATTERNS)
        order_number = self._extract_with_patterns(subject + " " + text, self.ORDER_NUMBER_PATTERNS)
        amount_str = self._extract_with_patterns(text, self.AMOUNT_PATTERNS)
        total_amount = None
        if amount_str:
            try:
                total_amount = float(amount_str.replace(",", ""))
            except ValueError:
                pass

        # Basic date from Date header
        ordered_at = None
        date_hdr = msg.get("Date")
        if date_hdr:
            try:
                from email.utils import parsedate_to_datetime
                ordered_at = parsedate_to_datetime(date_hdr)
            except Exception:
                pass

        result = {
            "merchant": merchant,
            "order_number": order_number,
            "total_amount": total_amount,
            "currency": "USD",  # default; improve with detection
            "items": [],  # placeholder for item extraction
            "ordered_at": ordered_at.isoformat() if ordered_at else None,
            "raw_subject": subject,
        }

        # If key fields missing, could call LLM fallback
        if not merchant and not order_number and self.llm_fallback:
            # In real use: await self.llm_fallback.parse(...)
            pass

        if merchant or order_number or total_amount:
            return result
        return None
