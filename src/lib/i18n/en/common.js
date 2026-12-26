import { day } from "./day.js";

/** 여러 화면이 같이 쓰는 말 */
export const common = {
  // 단추
  "취소": "Cancel",
  "확인": "OK",
  "닫기": "Close",
  "뒤로": "Back",
  "완료": "Done",
  "저장": "Save",
  "삭제": "Delete",
  "지우기": "Delete",
  "빼기": "Remove",
  "추가": "Add",
  "복사": "Duplicate",
  "바꾸기": "Replace",
  "나중에": "Later",
  "메뉴": "Menu",
  "다시 시도": "Try again",
  "불러오기": "Add",
  "내보내기": "Export",
  "이름 바꾸기": "Rename",
  "모두 선택": "Select all",
  "모두 해제": "Deselect all",
  "선택": "Select",
  "확대": "Zoom in",
  "축소": "Zoom out",

  // 상태
  "켜짐": "On",
  "꺼짐": "Off",
  "끔": "Off",
  "숨김": "Hidden",
  "자동": "Auto",
  "없음": "None",
  "이름 없음": "No name",
  "제목 없음": "Untitled",
  "설정": "Settings",
  "설정#하기": "Set up",
  "보기 전용": "View only",
  "불러오는 중…": "Loading…",

  // 큰 이름
  "대형": "Project",
  "대형#탭": "Projects",
  "플레이어": "Player",
  "휴지통": "Trash",
  "기기": "Device",
  "클라우드": "Cloud",
  "댄서": "Dancer",
  "인원": "Dancers",
  "관객": "Audience",
  "센터": "Center",
  "프리셋": "Presets",
  "메모": "Note",
  "영상": "Video",
  "음원": "Audio",
  "마킹 · 사물": "Marks · Props",

  // 수
  "{n}명": ["{n} dancer", "{n} dancers"],
  "인원 {n}": ["{n} dancer", "{n} dancers"],
  "인원 {n}명": ["{n} dancer", "{n} dancers"],
  "대형 {n}": "Formation {n}",
  "대형 {n}#칸": () => "", // 좁은 카드에는 잘리므로 번호만 남긴다
  "대형 {n}#수": ["{n} formation", "{n} formations"],
  "대형 {n}개": ["{n} formation", "{n} formations"],
  "인원 {n}#이름": "Dancer {n}",
  "댄서 {n}": "Dancer {n}",
  "{n}초": "{n}s",
  "{n}박#수": ["{n} beat", "{n} beats"],
  "1MB 미만": "<1MB",

  // 언제
  "방금": "Just now",
  "{n}분 전": "{n} min ago",
  "{n}시간 전": "{n} hr ago",
  "{n}일 전": ["{n} day ago", "{n} days ago"],
  "{m}월 {d}일": ({ m, d }) => day(m, d),
  "{m}월 {d}일 {time}": ({ m, d, time }) => `${day(m, d)}, ${time}`,

  // 메뉴 이름
  "{title} 메뉴": "{title} menu",
  "{name} 메뉴": "{name} menu",

  // 안내
  "문제가 생겼어요. 잠시 뒤 다시 해 주세요.": "Something went wrong. Please try again in a moment.",
  "잠시 뒤 다시 해 주세요.": "Please try again in a moment.",
  "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.": "Couldn't reach the server. Check your internet connection.",
  "서버를 깨우는 중 · 최대 1분": "Waking the server · up to 1 min",
  "지우지 못했어요.": "Couldn't delete it.",
};
